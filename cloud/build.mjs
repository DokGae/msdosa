import {readFileSync, mkdirSync, rmSync, copyFileSync, realpathSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const read = name => readFileSync(name,'utf8')
const files = [
  'index.html','style.css','admin.css','app.js','store.js','brands.js','admin.js',
  'brand/mising-dosa-character.png','brand/ulsan-mising-dosa.png','brand/mising-dosa-mark.png','brand/banner-mobile.png','brand/banner-pc.png',
  'fonts/pretendard.css','fonts/LICENSE'
]
for(const name of ['craft','ivory','vintage']){
  for(const device of ['pc','mobile']) files.push('banners/documentary/'+name+'-'+device+'.jpg')
}
for(const [,font] of read('fonts/pretendard.css').matchAll(/url\(([^)]+)\)/g)){
  if(!/^PretendardVariable\.subset\.\d+\.woff2$/.test(font))throw Error('Unexpected font')
  files.push('fonts/'+font)
}
for(const photo of read('cloud/photos.txt').trim().split(/\r?\n/)){
  if(!/^photos\/[0-8]-\d\.jpg$/.test(photo))throw Error('Unexpected sample')
  files.push(photo)
}
rmSync('dist',{recursive:true,force:true})
for(const file of files){
  if(realpathSync(file)!==resolve(file))throw Error('Asset symlink rejected')
  mkdirSync(dirname('dist/'+file),{recursive:true})
  copyFileSync(file,'dist/'+file)
}
console.log('Public assets:',files.length)
