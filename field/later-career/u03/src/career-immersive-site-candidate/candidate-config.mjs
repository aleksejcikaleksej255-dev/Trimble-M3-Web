/** Exact visual-only scene switches. No task/core inputs, placement edits or migration. */
const OLD=Object.freeze({
 key:'legacy',label:'Старая площадка',manifest:'tools/career-visible-assembly/manifest.json',
 manifestSHA:'06b410221d03411f629decb4066eb3cdfe18d090b79214d5b70315b1bf683eee',
 validation:'tools/career-visible-assembly/import-validation.json',validationSHA:'1d5cf99ee784a7d97c29446c18feecbc0d0acfd9d2aa8a79038b94ff840e125c',
 nodes:41,assets:15,triangles:125394,still:'tools/career-visible-assembly/day-K1.jpg'
});
const NEW=Object.freeze({
 key:'candidate',label:'Новая площадка · кандидат',manifest:'tools/career-rough-ground-props/manifest-stage5-flush-staging-rough-candidate.json',
 manifestSHA:'c0e8eeea3ea84120b7040b8fb6e9497d3cc10bd042fad7429c8e7cf18c429aa3',
 validation:'tools/career-rough-ground-props/assembly/import-validation.json',validationSHA:'bdb7a47f887199aa999e2d6397b3dce18aeb1d9bcbc8a4f3cf204ce68b950574',
 nodes:57,assets:25,triangles:129714,still:'tools/career-rough-ground-props/rough-K1-context-after.jpg'
});
const UNIFIED=Object.freeze({
 key:'unified',label:'Единая стройплощадка · кандидат',
 manifest:'tools/career-unified-visual-site/manifest-stage5-unified-visual.json',
 manifestSHA:'c1cd2f1a13a9d42d8f17b947473863ca33ddfa8aeafede272f5f650a4e40e0e3',
 validation:'tools/career-unified-visual-site/assembly/import-validation.json',validationSHA:'3fc949bc9ce07a3f08e7f2c69745140947bf573b11fcf98948fac139cca0bb44',
 nodes:59,assets:27,triangles:145578,still:'tools/career-unified-visual-site/unified-K1.jpg'
});
export const SCENES=Object.freeze({legacy:OLD,candidate:NEW,unified:UNIFIED});
export function selectScene(query){const k=query.get('scene')||'unified';if(!Object.hasOwn(SCENES,k))throw Error('Неизвестный visual preview');return SCENES[k]}
export const FAR_ASSETS=Object.freeze({
 'urban-far-retained-exact':Object.freeze({file:'tools/career-unified-visual-site/city-far-existing-only.glb',sha:'917e1746888685448e29f59cfa41e19fd0647e14c98762da2b74e1b8010be443'}),
 'woodland-horizon-visual':Object.freeze({file:'tools/career-city-horizon/forest-horizon.glb',sha:'bbdaa195106e52b80ff6f52c86b635d93543bdcca06923f74d15d54db7f7d30e'})
});
export const UNIFIED_FAR_PROFILE=Object.freeze({id:'far-only-retained-base-day',visualOnly:true,neverApplyToInstrumentOcular:true,sceneManifestSHA:UNIFIED.manifestSHA,farClipM:1950,fogStartM:500,fogEndM:1800,fogStrength:1});
/** Do not reuse the existing macro contract for training stations. This explicit
 * new policy applies only to the 3 external presentation camera IDs in exact
 * unified manifest. No live ocular, survey-camera or arbitrary far plane. */
export function validateUnifiedFarProfile(profile,camera){
 if(!profile)return null;
 if(camera?.visualOnly!==true||camera?.notInstrumentOcular!==true||camera?.instrumentOcular||camera?.surveyCamera||!['K1','K4','VIS_ART_ONLY'].includes(camera.id))throw Error('Far visual layer prohibited outside external art presentation');
 const k=Object.keys(UNIFIED_FAR_PROFILE);
 if(Object.keys(profile).length!==k.length||k.some(x=>profile[x]!==UNIFIED_FAR_PROFILE[x]))throw Error('Unexpected/potentially incompatible far visual profile');
 return UNIFIED_FAR_PROFILE;
}
export function verifyUnifiedManifest(m){
 const p=m.visualHorizonProfile;const c=m.cameras.filter(v=>v.id==='art-rough-eye');
 if(m.integrationGate!=='BLOCK_BLIND_REPLACEMENT'||p?.id!==UNIFIED_FAR_PROFILE.id||p.visualOnly!==true||p.neverApplyToInstrumentOcular!==true||p.applyOnlyToArtPresentation!==true||p.farClipM!==1950||p.fogStartM!==500||p.fogEndM!==1800)throw Error('Unexpected unified landscape profile');
 if(c.length!==1||JSON.stringify(c[0].position)!==JSON.stringify(ART_EYE.position)||JSON.stringify(c[0].target)!==JSON.stringify(ART_EYE.target)||c[0].lensMM!==ART_EYE.lensMM||!c[0].visualOnly||!c[0].notSurveyStation||!c[0].notOcular)throw Error('Unexpected unified art camera');
 const far=m.nodes.filter(n=>n.farOnly||n.visualOnly&&n.excludeFromSurveyRays&&n.excludeFromShadowCastingNearSite);
 if(far.length!==2||!far.every(n=>FAR_ASSETS[n.id]?.file===n.file&&FAR_ASSETS[n.id]?.sha===n.assetSHA256&&n.farOnly&&n.visualOnly&&n.excludeFromSurveyRays&&n.excludeFromShadowCastingNearSite&&n.decorOnly&&n.measurementTarget===false&&n.role==='background'))throw Error('Unexpected unified far assets');
}
export const PINNED_EYES=Object.freeze({
 K1:Object.freeze({position:Object.freeze([0,-2,1.6]),target:Object.freeze([67,58,10]),lensMM:31}),
 K4:Object.freeze({position:Object.freeze([-15,37,1.6]),target:Object.freeze([67,57,9]),lensMM:32})
});
export function verifyExactViews(m){
 for(const [id,p] of Object.entries(PINNED_EYES)){
  const cams=m.cameras.filter(c=>c.id===id);if(cams.length!==1||JSON.stringify(cams[0].position)!==JSON.stringify(p.position)||JSON.stringify(cams[0].target)!==JSON.stringify(p.target)||cams[0].lensMM!==p.lensMM)throw Error('Изменилась визуальная точка '+id);
 }
}
/** This fixed art presentation viewpoint is NOT a station. Only candidate with
 * exact proven static placements. No instrument/picking/handoff from this view. */
export const ART_EYE=Object.freeze({position:Object.freeze([38.2,12,1.67]),target:Object.freeze([54,26,2]),lensMM:33});
export function artPose(aspect){
 if(!Number.isFinite(aspect)||aspect<=0)throw Error('invalid viewport');
 const fov=Math.max(20,Math.min(105,2*Math.atan(18/ART_EYE.lensMM/aspect)*180/Math.PI));
 return {id:'VIS_ART_ONLY',position:[...ART_EYE.position],target:[...ART_EYE.target],fov,visualOnly:true,notInstrumentOcular:true};
}
/** Shared day-only art light. Old/new lamps have different IDs and position; no
 * inherited local spotlights. The same render-only parameters make a fair
 * camera comparison. HDR azimuth/elevation exactly from existing day kit.
 * No day/night task state, physical lux, range or instrumental effects. */
export function daylight(high){
 const a=232*Math.PI/180,e=37*Math.PI/180;
 return {
  skyTop:high?[.25,.49,1.05]:[.162,.337,.604],
  skyHorizon:high?[.73,.85,.98]:[.565,.672,.694],
  skyGround:high?[.17,.23,.27]:[.216,.209,.175],ambient:.74,
  sunDirection:high?[Math.cos(e)*Math.sin(a),Math.cos(e)*Math.cos(a),Math.sin(e)]:[.4045193493,-.4820873737,.7771459818],
  sunColor:high?[1,.92,.78]:[1,.871,.672],sunGain:high?2.45:1,
  moonDirection:[0,0,1],moonColor:[.45,.64,1],moonGain:0,spotCount:0,
  spotPositions:new Float32Array(15),spotDirections:new Float32Array(15),spotColors:new Float32Array(15),spotParams:new Float32Array(20),
  fogColor:high?[.72,.87,1.02]:[.565,.672,.694],fogNear:145,fogFar:550,fogStrength:.095,
  shadowEnabled:high,shadowSize:high?1536:0
 };
}
