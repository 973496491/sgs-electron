"""Offline exporter for the verified ten-year multi-page, unrotated card atlas."""
import hashlib, json, pathlib, shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tmp/ten-year-ggbond-cards-20261212'
ARCHIVE = ROOT / '卡牌归档/猪猪侠卡面'
DEST = ROOT / 'electron-next/resources/card-themes/ggbond'
def sha(data): return hashlib.sha256(data).hexdigest()
def read(p): return json.loads(p.read_text('utf-8-sig'))
def save(p, value): p.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', 'utf8')
def main():
    original = ARCHIVE/'source'; original.mkdir(parents=True, exist_ok=True)
    for name in ['cardZhuZhuXia.atlas','cardZhuZhuXia.png','cardZhuZhuXia1.png','sources.json']:
        src, dst = SOURCE/name, original/name
        if dst.exists(): assert src.read_bytes()==dst.read_bytes()
        else: shutil.copyfile(src,dst)
    atlas=read(original/'cardZhuZhuXia.atlas')
    pages=[Image.open(original/n).convert('RGBA') for n in atlas['meta']['image'].split(',')]
    audit=read(SOURCE/'preparation/mapping-audit.json')
    selection=read(ROOT/'卡牌归档/卡牌拆分/军争卡牌/texture-mapping.json')['frames']
    (DEST/'faces').mkdir(parents=True,exist_ok=True)
    index=[]; manifest={'schemaVersion':1,'id':'ggbond','revision':'20261212-ffde74fb5091','faces':{},'ranks':{},'suits':{}}
    font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',15)
    contact=Image.new('RGBA',(8*155,6*225),'#edf1f8'); draw=ImageDraw.Draw(contact)
    for i, row in enumerate(selection):
        key=row['resourceKey']; name=key+'.png'; entry=atlas['frames'][name]; f=entry['frame']
        assert not entry.get('rotated') and (f['w'],f['h'])==(135,190)
        assert entry['sourceSize']=={'w':135,'h':190} and entry['spriteSourceSize'].get('x',0)==entry['spriteSourceSize'].get('y',0)==0
        page=pages[f['idx']];box=(f['x'],f['y'],f['x']+f['w'],f['y']+f['h'])
        assert box[2]<=page.width and box[3]<=page.height
        image=page.crop(box); dest=DEST/'faces'/name;image.save(dest)
        assert Image.open(dest).convert('RGBA').tobytes()==image.tobytes()
        manifest['faces'][key]={str(s):'faces/'+name for s in range(1,5)}
        index.append({'olKey':key,'names':row['names'],'file':'faces/'+name,'sourceEntry':entry,'sourcePage':atlas['meta']['image'].split(',')[f['idx']],'sha256':sha(dest.read_bytes()),'rgbaSha256':sha(image.tobytes()),'rgbaEqual':True,'match':'exact texture name; OL identity/junzheng configuration verified in P00'})
        x,y=(i%8)*155+10,(i//8)*225+5; contact.paste(image,(x,y));draw.text((x,y+191),'/'.join(row['names']),fill='black',font=font)
    assert len(index)==44
    save(DEST/'manifest.json',manifest);save(ARCHIVE/'index.json',index);contact.save(ARCHIVE/'preview-44.png')
    # Keep ordinary face candidates distinct from small helper/non-face atlas entries.
    categories={'direct':[],'verifiedAliasCandidates':[],'uncovered':[],'nonOrdinary':[]}
    for row in audit['olAtlas']['exact']:
        f=row['olAtlasEntry']['frame'];categories['direct' if f['w']==186 and f['h']==260 else 'nonOrdinary'].append(row)
    for row in audit['olAtlas']['missing']:
        name=row['olName'];f=row['olAtlasEntry']['frame']
        category='verifiedAliasCandidates' if name in ['ShuiYanQiJun2_png.png','TengJia2_png.png'] else 'uncovered' if f['w']==186 and f['h']==260 else 'nonOrdinary'
        categories[category].append(row)
    assert sum(map(len,categories.values()))==111
    save(ARCHIVE/'coverage-audit.json',{'sourceAudit':'../../tmp/ten-year-ggbond-cards-20261212/preparation/mapping-audit.json','categories':categories,'counts':{k:len(v) for k,v in categories.items()},'shipped':44,'aliasesShipped':False,'limit':'Non-ordinary classification uses OL physical 186x260 face dimensions; exact match does not imply shipped or all-mode coverage.'})
    release=ROOT/'electron-next/release-files.json';mapping=read(release)
    for file in sorted(DEST.rglob('*')):
        if not file.is_file():continue
        target=str(file.relative_to(ROOT/'electron-next/resources')).replace('\\','/')
        if not any(r['target']==target for r in mapping['files']):mapping['files'].append({'sourceRoot':'repo','source':str(file.relative_to(ROOT)).replace('\\','/'),'target':target})
    save(release,mapping)
    (ARCHIVE/'README.md').write_text('# 猪猪侠卡面原始归档与首批导出\n\n原始双页图集与来源在source；保留官方原字节。index.json为44种身份军争底图与物理页/矩形/文件及RGBA哈希的精确映射；coverage-audit.json为OL历史111项分类，别名未交付。\n\n运行 `.venv-card-atlas/Scripts/python.exe -X utf8 tools/export_ggbond_cards.py` 可从固化原图重复导出；不支持旋转或非零裁边。正式PNG保持135×190 RGBA，四花色共用一张，原生点数/花色不在此包内。\n\npreview-44.png为全套离线预览，并非游戏截图。当前任务状态仅见doc/十周年猪猪侠卡面调查.md第10节。\n','utf8')
    save(SOURCE/'execution/P01-export.json',{'images':44,'pixelChecks':all(x['rgbaEqual'] for x in index),'manifest':str(DEST.relative_to(ROOT)/'manifest.json'),'sources':{p.name:sha(p.read_bytes()) for p in original.iterdir()},'coverage':{k:len(v) for k,v in categories.items()}})
    print('44 images exported, RGBA identical, manifest and release mapping saved')
if __name__=='__main__': main()
