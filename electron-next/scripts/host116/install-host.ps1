param([string]$ClientDirectory,[string]$PreviousDirectory,[string]$TargetDirectory=(Join-Path $env:APPDATA 'SGSOL'),[switch]$Uninstall)
$ErrorActionPreference='Stop'
$package=Split-Path $PSScriptRoot
. (Join-Path $package 'release-common.ps1')
if (!$ClientDirectory) {
    $ClientDirectory=(Read-Host '请输入官服微端安装目录（直接回车仅更新小抄）').Trim('"')
    if (!$ClientDirectory) {
        if ($Uninstall) {throw '请选择卸载目标'}
        & "$PSHOME\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$package\install.ps1" -ShowProgress -TargetDirectory $TargetDirectory
        exit $LASTEXITCODE
    }
    if(!$PreviousDirectory -and !$Uninstall){$PreviousDirectory=(Read-Host '迁移旧版壁纸可输入旧微端目录，回车跳过').Trim('"')}
}
$client=(Get-Item -LiteralPath $ClientDirectory).FullName
$exe=Resolve-ReleasePath $client 'SGSOL.exe'
$archive=Resolve-ReleasePath $client 'resources/app.asar'
$app=Resolve-ReleasePath $client 'resources/app'
$marker=Resolve-ReleasePath $client 'resources/app/.xc116'
$id=[guid]::NewGuid().ToString('N')
$backup=Resolve-ReleasePath $client "resources/xc-backup-$id"
$stage=Resolve-ReleasePath $client "resources/xc-stage-$id"
$hash='18E3F7E89483CE4B9E13EF1E09AE13D4BF3CDA5B7E101389484728D0CD3B861A'
function Get-HostDigest([string]$LiteralPath){
    $h=[Security.Cryptography.SHA256]::Create()
    $stream=[IO.File]::OpenRead($LiteralPath)
    try {return @{Hash=[BitConverter]::ToString($h.ComputeHash($stream)).Replace('-','')}}finally{$stream.Dispose();$h.Dispose()}
}
function Assert-ClientClosed {
    if(Get-Process -Name SGSOL -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe}){throw '请退出目标微端后重试'}
}
Assert-ClientClosed
$mutex=[IO.File]::Open((Resolve-ReleasePath $client 'resources/.xc-host.lock'),'OpenOrCreate','ReadWrite','None')
try {
    $exists=Test-Path -LiteralPath $app
    if($exists -and (!(Test-Path -LiteralPath $marker) -or (Get-Content -LiteralPath $marker -Raw) -ne $hash)){throw '已有其他外壳，未覆盖'}
    if($Uninstall){
        if($exists -and (Test-Path -LiteralPath $archive)){[IO.Directory]::Move($app,$backup);Write-Host "已恢复官方入口，备份 $backup"}
        return
    }
    if((Get-HostDigest -LiteralPath $exe).Hash -ne '912A3F1821F4A4B37BC432CA334A05FE758FD31197B1181B68E03570F1CC1CC7' -or (Get-HostDigest -LiteralPath $archive).Hash -ne $hash){throw '仅适配 Windows 官服 1.1.6'}
    $payload=Join-Path $package 'files'
    $saved=$env:ELECTRON_RUN_AS_NODE
    try {
        $env:ELECTRON_RUN_AS_NODE='1'
        & $exe "$PSScriptRoot\prepare.js" $archive $stage $payload | Out-Host
        if($LASTEXITCODE -or !(Test-Path -LiteralPath "$stage\.xc116")){throw '生成外壳失败'}
    }finally{$env:ELECTRON_RUN_AS_NODE=$saved}
    if($PreviousDirectory){
        $old=Resolve-ReleasePath $PreviousDirectory 'resources/app'
        $media=Resolve-ReleasePath $TargetDirectory 'User/microclient'
        foreach($sub in @('','local-wallpapers')){
            $folder=if($sub){Resolve-ReleasePath $old $sub}else{$old}
            if(!(Test-Path -LiteralPath $folder)){continue}
            foreach($file in Get-ChildItem -LiteralPath $folder -File){
                if($sub){
                    if($file.Name -notmatch '^[a-f0-9]{64}\.(jpg|webp|gif|png|bmp|avif)$'){continue}
                }elseif($file.Name -notmatch '^([0-9]{1,2}\.(mp4|png|jpg)|[0-9]*cards\.webp)$'){continue}
                $src=Resolve-ReleasePath $folder $file.Name
                $dst=Resolve-ReleasePath $TargetDirectory ('User/microclient/'+($sub+'/').TrimStart('/')+$file.Name)
                $sha=(Get-HostDigest -LiteralPath $src).Hash
                if($sub -and $sha -ne $file.BaseName){throw '旧壁纸校验失败'}
                if(!(Test-Path -LiteralPath $dst)){
                    New-ReleaseParent $dst
                    [IO.File]::Copy($src,"$dst.$id")
                    if((Get-HostDigest -LiteralPath "$dst.$id").Hash -ne $sha){throw '素材复制失败'}
                    [IO.File]::Move("$dst.$id",$dst)
                }
            }
        }
    }
    Assert-ClientClosed
    if($exists){[IO.Directory]::Move($app,$backup);Write-Host "备份 $backup"}
    $activated=$false
    try{
        [IO.Directory]::Move($stage,$app)
        $activated=$true
        & "$PSHOME\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$package\install.ps1" -ShowProgress -TargetDirectory $TargetDirectory
        if($LASTEXITCODE){throw '小抄安装失败'}
    }catch{
        if($activated){[IO.Directory]::Move($app,$stage)}
        if($exists){[IO.Directory]::Move($backup,$app)}
        throw
    }
    Write-Host "微端适配完成 $app"
}finally{$mutex.Dispose()}


