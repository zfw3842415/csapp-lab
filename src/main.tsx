import {ReadingMusic} from './components/ReadingMusic'
import {CourseSwitcher, shelfUrl} from './components/CourseSwitcher'
import {createRoot} from 'react-dom/client'
import './index.css'
import './styles/course-switcher.css'
import './styles/choices.css'
import './styles/diagrams.css'
import './styles/reader.css'
import './styles/responsive.css'
import App from './App'
import {SearchBox} from './components/Navigation'
import {normalizeRecord,storeName} from './lib/record'
import './styles/studio.css'
import './styles/lesson-controls.css'
import './styles/reading-music.css'
const host=document.getElementById('root')!
const style=document.querySelector<HTMLLinkElement>('[data-course-style]')
let root:ReturnType<typeof createRoot>|undefined
const lookup=document.getElementById('cover-search')
const front=document.getElementById('front')
let search:ReturnType<typeof createRoot>|undefined
function closeLookup(){
  if(!search)return
  search.unmount()
  search=undefined
  if(front&&!front.hidden)lookup?.focus({preventScroll:true})
}
function openLookup(){
  if(!front||front.hidden||root)return
  if(search){closeLookup();return}
  let recent:string[]=[]
  try{recent=normalizeRecord(JSON.parse(localStorage.getItem(storeName)||'null')).recent}catch{/* No saved sessions. */}
  search=createRoot(host)
  search.render(<SearchBox recent={recent} close={closeLookup}/>)
}
function activate(){
  closeLookup()
  const home=(!location.hash||location.hash==='#/'||location.hash==='#/home'||location.hash==='#/mountain')&&!!document.getElementById('front')
  if(home){root?.unmount();root=undefined}
  else if(!root){
    window.scrollTo({top:0,behavior:'instant'})
    root=createRoot(host)
    root.render(<App/>)
  }
}
function ready(){
  if(document.documentElement.hasAttribute('data-course-failed'))return
  if(style)style.media='all'
  document.documentElement.setAttribute('data-app-ready','')
  const shelf=document.querySelector<HTMLAnchorElement>('#front .cs-shelf')
  if(shelf)shelf.href=shelfUrl()
  const launcher=document.getElementById('cs-launcher')
  if(launcher)createRoot(launcher).render(<><ReadingMusic/><CourseSwitcher cover current="csapp-lab"/></>)
  window.addEventListener('hashchange',activate)
  window.addEventListener('course-search',openLookup)
  window.dispatchEvent(new Event('course-ready'))
  activate()
  if(lookup?.dataset.queued){
    delete lookup.dataset.queued
    lookup.removeAttribute('aria-busy')
    openLookup()
  }
}
if(style&&!style.sheet){
  style.addEventListener('load',ready,{once:true})
  style.addEventListener('error',ready,{once:true})
}else ready()
