module.exports = function installMenu(mainWindow, config, repair) {
const {BrowserWindow, ipcMain, shell, Menu, dialog, session} = require('electron')
function changeChannel(window, isSave = false) {
    dialog.showMessageBox(window, {
        type: 'warning',
        title: '提示',
        message: '切换到以下游戏大区，页面将会刷新',
        buttons: ['OL', '4399', '快玩', '百度', 'cancel']
    })
        .then((data) => {
            if (data.response == 0) {
                if (isSave) config.set('packageId', 1)
                window.webContents.send('rendererMsg', 'channel', 1)
            }
            if (data.response == 1) {
                if (isSave) config.set('packageId', 3)
                window.webContents.send('rendererMsg', 'channel', 3)
            }
            if (data.response == 2) {
                if (isSave) config.set('packageId', 5)
                window.webContents.send('rendererMsg', 'channel', 5)
            }
            if (data.response == 3) {
                if (isSave) config.set('packageId', 9)
                window.webContents.send('rendererMsg', 'channel', 9)
            }
        })
}
function resize(window) {
    dialog.showMessageBox(window, {
        type: 'warning',
        title: '提示',
        message: '修改分辨率，并默认下次打开微端时用该分辨率',
        buttons: ['1500*820(默认)', '1340*700', 'cancel']
    })
    .then((data) => {
        if (data.response == 0) {
            let wh = 1500+'*'+820;
            config.set('width', 1500)
            config.set('height', 820)
            mainWindow.setBounds({ width: 1500, height: 820 })
        }
        else if (data.response == 1) {
            let wh = 1340+'*'+700;
            config.set('width', 1340)
            config.set('height', 700)
            mainWindow.setBounds({ width: 1340, height: 700 })
        }
    })
}

ipcMain.on('show-context-menu', (event) => {
    if(event.sender !== mainWindow.webContents) return; const window = mainWindow;
    createContextMenu(window).popup(window);
});
ipcMain.handle('clear-current-account-session', async (event) => {
    if (event.sender !== mainWindow.webContents) {
        throw new Error('Invalid account switch window');
    }
    await session.defaultSession.clearStorageData({ storages: ['cookies'] });
});
function firstTimeAnnouncement(mainWindow) {
    dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: '三国杀打小抄微端说明',
        message: '本软件在原微端基础上增加以下功能，点击左上角脸谱处查看全部功能：\n' +
            '1. 三国杀打小抄\n' +
            '2. 兼容不同游戏大区\n' +
            '3. 多账号记录\n' +
            '4. 自定义动态壁纸\n' +
            '5. 屏蔽特效\n' +
            '6. 支持高分辨率\n' +
            '左上角可了解全部功能菜单。\n' +
            'PS：记录账号密码用的是明文存储，请勿在公共电脑使用“记录账号密码”。\n' +
            'PS2：怎么换背景，怎么换动态背景等问题请查看功能菜单里面的“查看说明”。\n' +
            'PS3：小抄使用过程中，会收集战局信息，这些数据仅用于数据分析、激活和统计等娱乐功能，绝不收集任何敏感信息。\n' +
            '免责声明：\n' +
            '1. 本软件完全免费，仅供个人学习和研究使用，禁止用于任何商业用途。\n' +
            '2. 本软件的所有内容版权归开发者所有，未经授权，禁止复制、分发、展示或使用。\n' +
            '3. 在使用本软件过程中产生的任何问题或损失，开发者概不负责。\n' +
            '4. 用户数据明文存储在用户电脑，开发者不对任何数据泄露负责，请用户注意隐私安全。\n'+
            '特别鸣谢：霜迟' ,
            buttons: ['以今日之大势，当行此计', '还是另寻他法吧']
    }).then((index) =>{
        if (index.response === 0) {
            config.set('firstTime', false);
        } else if (index.response === 1) {
            mainWindow.close();
        }
    })
}
function createContextMenu(window) {
    const isSpecialEffectBlocked = config.get('specialEffectBlocked', false);
    const specialEffectLabel = isSpecialEffectBlocked ? '屏蔽牌局特效（开）' : '屏蔽牌局特效（关）';
    const isShowBlocked = config.get('showBlocked', false);
    const showtLabel = isShowBlocked ? '屏蔽全屏三国秀（开）' : '屏蔽全屏三国秀（关）';
    const kaiZhanBlocked = config.get('kaiZhanBlocked', false);
    const kaiZhanLabel = kaiZhanBlocked ? '屏蔽开战特效（开）' : '屏蔽开战特效（关）';
    const jiShaBlocked = config.get('jiShaBlocked', false);
    const jiShaLabel = jiShaBlocked ? '屏蔽击杀特效（开）' : '屏蔽击杀特效（关）';

    return Menu.buildFromTemplate([
        {
            label: '账号选择（OL）',
            click: () => {
                window.webContents.send('rendererMsg', 'openAccountPicker');
            }
        },
        {
            label: '切换账号（OL）',
            click: () => {
                window.webContents.send('rendererMsg', 'switchAccount');
            }
        },
        {
            label: '切换游戏大区',
            click: () => {
                changeChannel(mainWindow, false);
            }
        },
        {
            label: '选择默认游戏大区',
            click: () => {
                changeChannel(mainWindow, true);
            }
        },
        {
            label: '修改分辨率',
            click: () => {
                resize(mainWindow);
            }
        },
        {
            label: specialEffectLabel,
            click: () => {
                const newStatus = !isSpecialEffectBlocked;
                config.set('specialEffectBlocked', newStatus);
            }
        },
        {
            label: showtLabel,
            click: () => {
                const newStatus = !isShowBlocked;
                config.set('showBlocked', newStatus);
            }
        },
        {
            label: kaiZhanLabel,
            click: () => {
                const newStatus = !kaiZhanBlocked;
                config.set('kaiZhanBlocked', newStatus);
            }
        },
        {
            label: jiShaLabel,
            click: () => {
                const newStatus = !jiShaBlocked;
                config.set('jiShaBlocked', newStatus);
            }
        },
        {
            label: '查看说明文档',
            click: () => {
                shell.openExternal("https://docs.qq.com/doc/DWm9RRXRwU1B3b1lR");
            }
        },
        {
            label: '修复小抄脚本',
            click: () => {
                repair();
            }
        },
        {
            label: '你的鼓励对我来说很重要',
            click: () => {
                shell.openExternal("https://afdian.net/a/yimadaO_o");
            }
        }
    ]);
}

if(config.get('firstTime')) firstTimeAnnouncement(mainWindow)
}
