// App Script environment wrappers. Never ship keys to browser.
function randomUUID(){return Utilities.getUuid();}
function sha256Hex(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(x=>((x+256)%256).toString(16).padStart(2,'0')).join('');}
function cloudNow(){return Utilities.formatDate(new Date(),'Asia/Ho_Chi_Minh','yyyy-MM-dd');}
