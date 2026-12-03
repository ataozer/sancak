// Oyunun web dosyalarını (index.html + maps/) Capacitor'ın www klasörüne kopyalar.
import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'..','..'),www=path.resolve(here,'..','www');
fs.rmSync(www,{recursive:true,force:true});fs.mkdirSync(path.join(www,'maps'),{recursive:true});
fs.copyFileSync(path.join(root,'index.html'),path.join(www,'index.html'));
for(const f of fs.readdirSync(path.join(root,'maps')))if(f.endsWith('.js'))fs.copyFileSync(path.join(root,'maps',f),path.join(www,'maps',f));
console.log('www hazır:',fs.readdirSync(path.join(www,'maps')).length,'harita');
