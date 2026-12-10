const fs = require('node:fs');
const path = require('node:path');

const version = process.argv[2];
const mac = process.argv[3] === 'mac';
if (!/^0\.[23]\.(0|[1-9]\d*)$/.test(version || '') || Number(version.split('.')[2]) > 65535) {
  throw new Error('桌面 App 版本号无效');
}
const root = path.resolve(__dirname, '..');
const packageFile = path.join(root, 'package.json');
const packageInfo = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
packageInfo.version = version;
const defaultNotes = [
  '版本发布中心已发布新版本。安装后可继续使用甄选未来。',
  mac ? '以后每次正式发布，Mac App 都会在右下角提醒下载并安装新版。'
    : '以后每次正式发布，Windows App 都会在右下角提醒下载并安装新版。',
];
const siteNotesFile = path.join(root, '..', 'xingmai', 'public', 'shared', 'app', 'desktop-release-notes.json');
const siteNotes = fs.existsSync(siteNotesFile) ? JSON.parse(fs.readFileSync(siteNotesFile, 'utf8')) : null;
const notes = siteNotes?.version === version ? siteNotes.notes : defaultNotes;
fs.writeFileSync(packageFile, JSON.stringify(packageInfo, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'release-notes.json'), JSON.stringify({ version, notes }, null, 2) + '\n');
