const {test}=require('node:test'),assert=require('node:assert/strict');
const {documentHint}=require('../electron/document-hints.cjs');
const {fixturePdf}=require('./document-import-real.cjs');
test('advisory PDF hints distinguish detectable drawing, image and text resources without guessing compressed content',()=>{
 assert.match(documentHint('logo.pdf',fixturePdf(true)),/Vector drawing/);
 assert.match(documentHint('photo.pdf',fixturePdf(false)),/Embedded image/);
 assert.match(documentHint('letter.pdf',Buffer.from('%PDF-1.4\n/Type /Font\n')),/Text resources/);
 assert.match(documentHint('opaque.pdf',Buffer.from('%PDF-1.4\n/Filter /FlateDecode\n')),/unverified/);
 assert.match(documentHint('wrong.pdf',Buffer.from('unknown')),/unverified/);
});
