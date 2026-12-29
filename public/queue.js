self.addEventListener("sync",event=>{
 if(event.tag!=="mantis-uploads")return
 event.waitUntil((async()=>{
 const headers={"X-Mantistype":"1","Content-Type":"application/json"}
 const session=await fetch("/api/session",{headers,cache:"no-store"})
 if(!session.ok)throw Error("Session unavailable")
 const user=await session.json()
 if(!user)return
 const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
 const open=indexedDB.open("mantis.queue",2)
 open.onupgradeneeded=()=>{
   const db=open.result
   const pending=db.objectStoreNames.contains("pending")?open.transaction.objectStore("pending"):db.createObjectStore("pending",{keyPath:"id"})
   if(!pending.indexNames.contains("owner"))pending.createIndex("owner","owner")
 }
 const db=await req(open)
 let deferred=false
 try{
 const store=()=>db.transaction("pending","readwrite").objectStore("pending")
 for(const item of await req(store().index("owner").getAll(user.id))){
 if(item.rejected)continue
 if(Date.now()-item.created<30000){deferred=true;continue}
 const response=await fetch("/api/imports",{method:"POST",headers:{...headers,"X-Account":user.id},body:JSON.stringify([item.row])})
 if([400,413,422].includes(response.status)){await req(store().put({...item,rejected:true}));continue}
 if(!response.ok)throw Error("Upload deferred")
 await req(store().delete(item.id))
 }
 if(deferred)throw Error("Live upload in progress")
 }finally{db.close()}
 })())
})
