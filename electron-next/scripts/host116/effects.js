const bgList = [1,15,2,3,4,5,6,23,9,10,11,12,13,14,26,17,18,19,20,21]
const newEffectBlockList = ['https://web.sanguosha.com/220/h5_2/res/assets/animate/game/neweffect/', 'https://web.sanguosha.com/220/h5_2/res/runtime/pc/voice/spelleffect/3d_']
const newEffectBlockListException = ['https://web.sanguosha.com/220/h5_2/res/assets/animate/game/neweffect/Plot_tiesuolianhuan', 'https://web.sanguosha.com/220/h5_2/res/assets/animate/game/neweffect/EFF_hejiu']
const kaiZhanEffectList = ['https://web.sanguosha.com/220/h5_2/res/runtime/pc/officer/icon/big/officer_kaizhan', 'https://web.sanguosha.com/220/h5_2/res/runtime/pc/officer/icon/big/officer_kaizhan', 'https://web.sanguosha.com/220/h5_2/res/assets/animate/hall/tablestart/kaizhannew']
const sk = { redirectURL: 'data:basic;base64,EwBMQVlBQU5JTUFUSU9OOjEuNy4wBgBEcmFnb24OAHJvb3QKYm9uZQpwbGF5AfwAAAAAAQAAAAIAq6omQgIAAP//AgAAAAAAAAIAq6omQgEAAH9DAACAPwAAAAAAAAAAAACAPwAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAf0MAAIA/AAAAAAAAAAAAAIA/AAAAAAAAAAAAAAAAAAAAAAEAAAACAgAAAAAAAgCrqiZCAQAAfkMAAIA/AAAAAAAAAAAAAIA/AACAPwAAgD8AAAAAAAAAAAAAAAABAAB/QwAAgD8AAAAAAAAAAAAAgD8AAIA/AACAPwAAAAAAAAAACAAIAAEAAAAcAHBsYWNlaG9sZGVyLnBuZwpwbGFjZWhvbGRlcgoAAIA/AACAPwAAgEAAAIBAAADAfwAAwH8AAMB/AADAfwEAAgAAAAAAAAACAAQAcm9vdAkAdW5kZWZpbmVkAADAfwAABABib25lBAByb290AADAfwAACAAQAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAAAAAAAAAAACAPwAAAAAAAAAAAACAPwAAgL8AAIC/AAAAAAAAAAAAAAAAAAABAAEAAAAAAQAAAAEAAAAAAAEABABib25lBABib25lBABudWxsAAAeAApib25lCnBsYWNlaG9sZGVyCnBsYWNlaG9sZGVyCgEBAQAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgEAAAIBAAAAAAAAAAAAAAAAAAAAAAA==' };
const png = { redirectURL: 'data:basic;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAADklEQVR4AWNgGAWgEAAAAQgAAfZFpq0AAAAASUVORK5CYII=' };

module.exports=function attach(win,config,media){
 const fs=require('fs'),path=require('path'),ses=win.webContents.session
 function file(name){
   if(!/^(?:cards[.]webp|[0-9]{1,2}[.](?:mp4|jpg|png)|local-wallpapers[/][a-f0-9]{64}[.](?:jpg|webp|gif|png|bmp|avif))$/i.test(name))return
   const target=path.join(media,name)
   try{if(fs.statSync(target).isFile()&&fs.realpathSync(target).toLowerCase()===target.toLowerCase())return target}catch(_){}
 }
 ses.protocol.registerFileProtocol('myprotocol',(req,done)=>done(file(req.url.slice(12).split('?')[0])||{error:-6}))
 function decide(url){
        const specialEffectBlocked = config.get('specialEffectBlocked')
        const showBlocked = config.get('showBlocked')
        const kaiZhanBlocked = config.get('kaiZhanBlocked')
        const jiShaBlocked = config.get('jiShaBlocked')

        let isBlocked = newEffectBlockList.some(blockedUrl => url.startsWith(blockedUrl));
        let isBlockedKaiZhan = kaiZhanEffectList.some(blockedUrl => url.startsWith(blockedUrl))
        let isException = newEffectBlockListException.some(exceptionUrl => url.startsWith(exceptionUrl));
        if(jiShaBlocked){
            if (/\/res\/assets\/animate\/game\/effect\/(?:OL_PaiJu_BaoDian|[a-z0-9]{1,3}?lian)\w*\.sk(?:\?v=-?\d+)?$/.test(url)) return (sk); // 击杀特效
            if (url.includes('placeholder.png') && url.includes('/220/h5_2/res/assets/animate/')) return (png); // 图片请求
        }

        if (showBlocked && url.startsWith('https://web.sanguosha.com/220/h5_2/res/runtime/pc/AvatarShow/FullScreenShow/')) {
            return ({cancel: true});
        }
        else if (specialEffectBlocked && isBlocked && !isException) {
            return ({cancel: true});
        } else if (kaiZhanBlocked && isBlockedKaiZhan) {
            return ({cancel: true});
        } else if (url === 'https://mygame.5054399.com/js/stat.js' || url.startsWith('https://4399logs.4399doc.com/event/')) {
            return ({cancel: true});

   } else if(url.startsWith('https://web.sanguosha.com/220/h5_2/res/assets/cards/normal/officerCards.webp')&&file('cards.webp')){
     return {redirectURL:'myprotocol:/cards.webp'}
   } else if(url.startsWith('https://web.sanguosha.com/220/h5_2/res/runtime/pc/wallpaper/bg/')){
     const match=url.match(/[/]([0-9]+)[.](?:jpg|png)(?:[?]|$)/i)
     const index=match&&bgList.indexOf(Number(match[1]))+1
     const name=index&&['mp4','jpg','png'].map(ext=>index+'.'+ext).find(file)
     const video=name&&name.endsWith('.mp4')
     if(!win.isDestroyed())win.webContents.send('set-video-path',video?'myprotocol:/'+name:'')
     if(name)return video?{cancel:true}:{redirectURL:'myprotocol:/'+name}
   }
   return {}
 }
 ses.webRequest.onBeforeRequest((req,done)=>{let result={};try{result=decide(req.url)}finally{done(result)}})
}
