import {art,type ArtId} from './art'
import type {Upgrade} from '../game'

const glyphs={
  layers:'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  bag:'M8 7V5q0-3 4-3t4 3v2 M6 6h12l3 14-2 1H5l-2-1z M8 10v1m8-1v1 M8 15h8v4H8z',
  gear:'M9 5l1-3h4l1 3 2 1 3-.4 2 3.4-2.2 2v2l2.2 2-2 3.4-3-.4-2 1-1 3h-4l-1-3-2-1-3 .4L2 15l2.2-2v-2L2 9l2-3.4 3 .4z M15.5 12a3.5 3.5 0 1 0-7 0a3.5 3.5 0 0 0 7 0',
  pause:'M7 5h2v14H7z M15 5h2v14h-2z',
  play:'M6 4v16l13-8z',
  auto:'M3 10a9 9 0 0 1 15-5l2 2m0-5v5h-5 M21 14a9 9 0 0 1-15 5l-2-2m0 5v-5h5',
  close:'M5 5l14 14M19 5L5 19',
  sword:'M4 20l5-5 M4 12l8 8 M8 13L18 3h3v3L11 16 M14 10l6-6',
  fast:'M3 6l6 6-6 6m9-12 6 6-6 6',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  spark:'M12 1Q11 11 2 12q9 1 10 11 1-10 10-11Q13 11 12 1Z',
  sound:'M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M18.5 6.5a8 8 0 0 1 0 11',
  mute:'M4 9v6h4l5 4V5L8 9z M16 9l5 6 M21 9l-5 6',
  hammer:'M13.5 3.5l7 7-2.8 2.8-2.2-2.2-7.3 7.3-3.6-3.6 7.3-7.3-2.2-2.2z M4.4 19.6l3.7-3.7'
}
export const glyph=(id:keyof typeof glyphs)=>`<svg class="glyph" viewBox="0 0 24 24" fill="${['pause','play','spark'].includes(id)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[id]}"/></svg>`
export const icon=(id:ArtId,cls='')=>`<span class="art ${cls}">${art(id)}</span>`
export function button(action:string,content:string,title='',cls='',pressed?:boolean){
  return `<button type="button" data-action="${action}" class="${cls}"${pressed===undefined?'':` aria-pressed="${pressed}"`} ${title?`aria-label="${title}" title="${title}"`:''}>${content}</button>`
}
export const divider=`<div class="divider">${glyph('spark')}</div>`
export function panel(title:string,content:string,close=true,cls=''){
  return `<section class="panel ${cls}" role="dialog" aria-modal="true" aria-label="${title}">${close?button('close',glyph('close'),'关闭','close'):''}<h2>${title}</h2>${divider}${content}</section>`
}
export const meter=(id:string)=>`<div class="meter" id="${id}"><i></i><span></span></div>`
export function item(u:Upgrade,index?:number,note='') {
  const body=`${icon(u.icon,'item-icon')}<div><small>${u.kind}</small><strong>${u.name}</strong><p>${u.description}</p>${note?`<em class="evo-note">${note}</em>`:''}</div>`
  return index===undefined?`<div class="item">${body}</div>`:button('pick-'+index,body,'','card'+(note?' evolves':''))
}
