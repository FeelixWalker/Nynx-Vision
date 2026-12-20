import { useEffect, useRef, useState } from 'react';
import { workspaceTranslations } from '../utils/workspaceTranslations';
import type { PokemonLanguageCode } from '../utils/localizedPokemon';
const KEY='pokemmo-text-settings-v1';
function readLanguage():PokemonLanguageCode { try { const language=JSON.parse(localStorage.getItem(KEY) ?? '{}').language; return ['en','fr','pt','es','zh','ja','ko'].includes(language)?language:'en'; } catch {return 'en';} }
export function useVisionLanguage(ready:boolean) {
  const [language,setLanguage]=useState(readLanguage);
  const texts=useRef(new WeakMap<Text,{original:string;last:string}>());
  const attributes=useRef(new WeakMap<Element,Record<string,{original:string;last:string}>>());
  useEffect(()=>{const update=(event:StorageEvent)=>{if(event.key===KEY)setLanguage(readLanguage());};window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update);},[]);
  useEffect(()=>{
    const root=document.querySelector('.supply-shell'); if(!ready || !root)return;
    const dictionary=workspaceTranslations(language);
    const translate=(value:string)=>{const key=value.trim().replace(/\s+/g,' ');const exact=dictionary[key] ?? (key.startsWith('Scope: ') && dictionary.Scope ? `${dictionary.Scope}: ${key.slice(7)}` : undefined);return exact?value.replace(value.trim(),exact):value;};
    const skip=(element:Element|null)=>!element || Boolean(element.closest('[contenteditable],script,style,pre,code,.player-notes'));
    const visit=(node:Node)=>{
      if(node.nodeType===Node.TEXT_NODE){const text=node as Text;if(skip(text.parentElement))return;const current=text.nodeValue ?? '';let entry=texts.current.get(text);if(!entry || current!==entry.last && current!==entry.original)entry={original:current,last:current};const next=translate(entry.original);entry.last=next;texts.current.set(text,entry);if(current!==next)text.nodeValue=next;return;}
      if(!(node instanceof Element) || skip(node))return;
      const saved=attributes.current.get(node) ?? {};
      for(const key of ['title','aria-label','placeholder']){const current=node.getAttribute(key);if(!current)continue;let entry=saved[key];if(!entry || current!==entry.last && current!==entry.original)entry={original:current,last:current};const next=translate(entry.original);entry.last=next;saved[key]=entry;if(current!==next)node.setAttribute(key,next);}
      attributes.current.set(node,saved);node.childNodes.forEach(visit);
    };
    visit(root);
    const observer=new MutationObserver(changes=>{for(const change of changes){if(change.type==='characterData' || change.type==='attributes')visit(change.target);else change.addedNodes.forEach(visit);}});
    observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder']});
    return()=>observer.disconnect();
  },[language,ready]);
}
