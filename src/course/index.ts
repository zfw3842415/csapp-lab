import {chapterOf,outline,type Chapter,type Summary,type Section} from './outline'
export * from './outline'
import n1 from './notes/1.json'
import meta1 from './notes/meta-1.json'
import n2 from './notes/2.json'
import meta2 from './notes/meta-2.json'
import n3 from './notes/3.json'
import meta3 from './notes/meta-3.json'
import n4 from './notes/4.json'
import meta4 from './notes/meta-4.json'
import n5 from './notes/5.json'
import meta5 from './notes/meta-5.json'
import n6 from './notes/6.json'
import meta6 from './notes/meta-6.json'
import n7 from './notes/7.json'
import meta7 from './notes/meta-7.json'
import n8 from './notes/8.json'
import meta8 from './notes/meta-8.json'
import n9 from './notes/9.json'
import meta9 from './notes/meta-9.json'
import n10 from './notes/10.json'
import meta10 from './notes/meta-10.json'
import n11 from './notes/11.json'
import meta11 from './notes/meta-11.json'
import n12 from './notes/12.json'
import meta12 from './notes/meta-12.json'
import nA from './notes/A.json'
import metaA from './notes/meta-A.json'
const notes={'1':n1,'2':n2,'3':n3,'4':n4,'5':n5,'6':n6,'7':n7,'8':n8,'9':n9,'10':n10,'11':n11,'12':n12,'A':nA} as unknown as Record<string,Section[]>
export const summaries={...meta1,...meta2,...meta3,...meta4,...meta5,...meta6,...meta7,...meta8,...meta9,...meta10,...meta11,...meta12,...metaA} as unknown as Record<string,Summary>
export const chapters:Chapter[]=outline.map(ch=>({...ch,sections:notes[ch.id]}))
export const sections=chapters.flatMap(c=>c.sections)
export const allTopics=sections.flatMap(s=>s.topics)
export const allQuestions=sections.flatMap(section=>section.quiz.map((q,i)=>({section,q,key:section.id+'-'+i})))
export const getSection=(id:string)=>sections.find(s=>s.id===id)??sections[0]
export const getChapter=(id:string)=>chapters.find(c=>c.id===chapterOf(id))??chapters[0]
export const keyForTopic=(id:string)=>'topic-'+id
