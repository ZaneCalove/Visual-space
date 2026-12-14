import assert from 'node:assert/strict';
import {INITIAL_MODELS,newProject,buildProject} from '../docs/builder-core.js';
import {modelQuestion} from '../docs/completion-model.js';
import {validateCompletion,gradeReference,copy} from '../docs/completion-core.js';
for(const preset of INITIAL_MODELS)for(const target of ['front','top','left']){
 const model=buildProject(newProject(preset.id));
 const doc=validateCompletion(modelQuestion({...model,name:preset.name},target));
 assert.equal(doc.views[target].entities.length,0);
 doc.views[target].entities=copy(doc.reference.views[target]);
 assert.equal(gradeReference(doc).passed,true,preset.id+'/'+target);
 model.geometry.dispose();
}
console.log('PASS: 54 model-derived questions validate, leave the target blank, and accept their reference third view with visible-edge precedence.');
