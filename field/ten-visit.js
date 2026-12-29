// A separate tab-local scratch store for the inspector and all its device frames.
(()=>{
 if(window===parent)return;
 const owner=window.frameElement?.dataset.visit==='yes';
 if(!owner&&!parent.__tenStores)return;
 function store(){
  const m=new Map();
  return {get length(){return m.size},key(i){return [...m.keys()][i]??null},getItem(k){return m.get(String(k))??null},setItem(k,v){m.set(String(k),String(v))},removeItem(k){m.delete(String(k))},clear(){m.clear()}};
 }
 window.__tenStores=owner?{localStorage:store(),sessionStorage:store()}:parent.__tenStores;
 for(const [key,value] of Object.entries(window.__tenStores))Object.defineProperty(window,key,{value});
 if(owner)window.__tenVisit=window.frameElement.dataset.mission;
})();
