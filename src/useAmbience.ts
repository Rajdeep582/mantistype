import {useEffect,useRef} from "react";
import type {Settings} from "./settings";
import type {ambient} from "./ambience";
export function useAmbience(s:Settings){
 const current=useRef<ReturnType<typeof ambient>>(undefined);
 const level=useRef(s.ambientVolume);
 useEffect(()=>{
   level.current=s.ambientVolume;
   current.current?.volume(level.current);
 },[s.ambientVolume]);
 useEffect(()=>{
   if(s.ambient==="Off")return;
   let active=true;
   void import("./ambience").then(({ambient})=>{
     if(active)current.current=ambient({...s,ambientVolume:level.current});
   });
   return ()=>{active=false;current.current?.stop();current.current=undefined};
 },[s.ambient]);
}