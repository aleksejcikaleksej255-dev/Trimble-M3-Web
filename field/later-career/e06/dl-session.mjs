if(window.parent!==window&&new URLSearchParams(location.search).get('ecMission')==='E06'){
 window.__dlBridge={active:true,attach(api){parent.attachSouth(window,api)},
 onReading(result){parent.southReading(window,result)},onRejected(reason){parent.southError(window,reason)},onExport(){}};
}
