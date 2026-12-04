import {useEffect,useState} from "react";
import {apiBlob} from "./api.js";

export function usePrivateImagePreview(fileId) {
  const [preview,setPreview]=useState({url:"",error:""});
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true,url="";
    if (!fileId) {setPreview({url:"",error:""});return;}
    setPreview({url:"",error:""});
    apiBlob(`/files/${encodeURIComponent(fileId)}`).then(({blob})=>{
      if (!active) return;
      url=URL.createObjectURL(blob);
      setPreview({url,error:""});
    }).catch(error=>{if(active)setPreview({url:"",error:`Saved image could not be loaded: ${error.message}`});});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[fileId,attempt]);
  return {...preview,retry:()=>setAttempt(value=>value+1)};
}
