import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
const url=pathToFileURL('dist/legacy/index.html').href+'?studio'
console.log(url)
const exe=[process.env.ProgramFiles,process.env.LOCALAPPDATA].map(dir=>dir+'/Google/Chrome/Application/chrome.exe').find(existsSync)
if(exe)spawn(exe,[url],{detached:true,stdio:'ignore'}).unref()
