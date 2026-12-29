/** One final visual-only early workface. All source manifests tightly pinned. */
import {verifyExactViews,verifyUnifiedManifest,UNIFIED_FAR_PROFILE,FAR_ASSETS,daylight,artPose} from '../career-immersive-site-candidate/candidate-config.mjs';
export {verifyExactViews,FAR_ASSETS,daylight,artPose};
export const DETAIL='tools/career-unified-ground-lookdev/assets/manifest.json';
export const EARLY=Object.freeze({
 key:'early',label:'Ранняя стройплощадка · кандидат',
 manifest:'tools/career-early-construction-courtyard/manifest-stage5-early-workface.json',
 manifestSHA:'62308a08cec878f1a6b8def2b172f8dc9d05c8df916e7d11bf8c56f30a8c3161',
 validation:'tools/career-early-construction-courtyard/assembly/import-validation.json',
 validationSHA:'6dd008428f803293f60ecf171c1b388575b65f7ba29a5148ba41ff6eb62860d4',
 nodes:59,assets:27,triangles:143547,still:'tools/career-early-construction-courtyard/early-K1.jpg'
});
const BASE_SHA='c1cd2f1a13a9d42d8f17b947473863ca33ddfa8aeafede272f5f650a4e40e0e3';
const OLD_COURT='tools/career-f01-ground-contact-fix/courtyard-stylobate-f01-flush.glb';
const NEW_COURT='tools/career-early-construction-courtyard/courtyard-stage5-early-workface.glb';
const NEW_COURT_SHA='1fd561bdc09591210742fbefbf5048e8e9e99afabbb16b33efaf355efcc449e6';
const TERRAIN='tools/career-amber-complex/terrain-ground-pit.glb';
const TERRAIN_SHA='ad110ccbd8325fd7e2430c4b4914809b6312629397a60eece1a8b9112f07e858';
export const EARLY_FAR_PROFILE=Object.freeze({...UNIFIED_FAR_PROFILE,sceneManifestSHA:EARLY.manifestSHA});
export function selectScene(query){
 if(query.has('scene')&&query.get('scene')!=='early')throw Error('Эта версия только для ранней визуальной стройплощадки');
 return EARLY;
}
// New source-specific profile. Existing distant renderer fog/geometry unchanged.
// Caller supplies only proven contextual eyes; an optical/survey camera is never allowed.
export function validateEarlyFarProfile(profile,camera){
 if(!profile)return null;
 if(camera?.visualOnly!==true||camera?.notInstrumentOcular!==true||camera.instrumentOcular||camera.surveyCamera||!['K1','K4','VIS_ART_ONLY'].includes(camera.id))throw Error('Far visual layer only for external contextual art eyes');
 const keys=Object.keys(EARLY_FAR_PROFILE);
 if(Object.keys(profile).length!==keys.length||keys.some(k=>profile[k]!==EARLY_FAR_PROFILE[k]))throw Error('Unexpected early candidate far profile');
 return EARLY_FAR_PROFILE;
}
export function verifyEarlyManifest(m){
 // This prior helper verifies the exact unchanged far flags/profile/camera contracts.
 verifyUnifiedManifest(m);
 const p=m.earlyCourtyardVisibility;
 const court=m.nodes.filter(n=>n.id==='courtyard-stylobate');
 if(m.integrationGate!=='BLOCK_BLIND_REPLACEMENT'||p?.authority!=='VISUAL_ONLY'||p.baseUnifiedManifestSHA256!==BASE_SHA||p.originalCourtyardFile!==OLD_COURT||p.optionalEarlyFile!==NEW_COURT||p.optionalEarlySHA256!==NEW_COURT_SHA||p.noChangesToActualTerrainOrCoordinates!==true||p.exactWorkingPadsRetained!==true||p.other58NodesAndAssetsUnchanged!==true)throw Error('Unexpected early working-grade provenance');
 if(court.length!==1||court[0].file!==NEW_COURT||m.nodes.some(n=>n.file===OLD_COURT)||m.assetPins?.[NEW_COURT]?.sha256!==NEW_COURT_SHA||m.assetPins?.[TERRAIN]?.sha256!==TERRAIN_SHA)throw Error('Unexpected early geometry source');
}
