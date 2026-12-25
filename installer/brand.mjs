import * as R from 'resedit';import fs from 'fs';
const [,,file,ver]=process.argv;const exe=R.NtExecutable.from(fs.readFileSync(file),{ignoreCert:true}),res=R.NtExecutableResource.from(exe);
const ico=R.Data.IconFile.from(fs.readFileSync('stage/resources/app/icon.ico'));const g=R.Resource.IconGroupEntry.fromEntries(res.entries);console.log(g.map(x=>[x.id,x.lang]));
R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,g[0]?.id??1,g[0]?.lang??1033,ico.icons.map(i=>i.data));
const v=R.Resource.VersionInfo.fromEntries(res.entries)[0];const l=v.getAllLanguagesForStringValues()[0];const p=ver.split('.').map(Number);
v.setFileVersion(p[0],p[1],p[2],0,l.lang);v.setProductVersion(p[0],p[1],p[2],0,l.lang);v.setStringValues(l,{FileDescription:'NEXUS HUB',ProductName:'NEXUS HUB',CompanyName:'M3 Studio',InternalName:'NEXUS HUB',OriginalFilename:'NEXUS HUB.exe',LegalCopyright:'© 2026 M3 Studio'});v.outputToResourceEntries(res.entries);
res.outputResource(exe);fs.writeFileSync(file,Buffer.from(exe.generate()));
