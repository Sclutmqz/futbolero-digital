/**
 * FUTBOLERO DIGITAL - FASE 1
 * Apps Script Web App: execute as ME; access ANYONE.
 * Security boundary: all commands validated here. Never put admin secrets in GitHub.
 * This implementation is an MVP; audit and load test before public production.
 */
const DB = {
  Config:['key','value'],
  Users:['id','email','name','salt','passwordHash','role','status','createdAt','failedAttempts','lockedUntil'],
  Invitations:['id','codeHash','createdBy','expiresAt','maxUses','used','status','createdAt'],
  Sessions:['id','userId','tokenHash','expiresAt','createdAt'],
  Tournaments:['id','name','season','phase','status','createdAt'],
  Teams:['id','name','shortName','crestUrl','externalId'],
  Rounds:['id','tournamentId','number','type','status'],
  Matches:['id','roundId','homeId','awayId','kickoffAt','status','homeScore','awayScore'],
  Predictions:['id','matchId','userId','pick','updatedAt'],
  PlayoffSeries:['id','roundId','firstLegMatchId','secondLegMatchId','winnerTeamId'],
  AdvancementPicks:['id','seriesId','userId','teamId','updatedAt'],
  ScoreEvents:['id','userId','tournamentId','roundId','sourceId','kind','points','createdAt'],
  Champions:['id','tournamentId','roundId','userId','kind','points'],
  AuditLog:['id','actorId','action','details','createdAt']
};
const PROPS=PropertiesService.getScriptProperties();
const now=()=>new Date().toISOString();
const uuid=()=>Utilities.getUuid();
function book_(){const id=PROPS.getProperty('SPREADSHEET_ID');if(!id)throw Error('Ejecuta setupDatabase() primero');return SpreadsheetApp.openById(id)}
function sheet_(name){const sh=book_().getSheetByName(name);if(!sh)throw Error('Tabla no encontrada: '+name);return sh}
function rows_(name){const vals=sheet_(name).getDataRange().getDisplayValues();if(vals.length<2)return [];const h=vals[0];return vals.slice(1).filter(r=>r[0]).map((r,i)=>Object.assign({__row:i+2},Object.fromEntries(h.map((k,j)=>[k,r[j]]))))}
function add_(name,obj){const keys=DB[name];sheet_(name).appendRow(keys.map(k=>obj[k]??''))}
function patch_(name,row,changes){const sh=sheet_(name);for(const [k,v] of Object.entries(changes)){const col=DB[name].indexOf(k)+1;if(col)sh.getRange(row,col).setValue(v)}}
function hash_(v){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('')}
function pwHash_(pass,salt){let x=salt+':'+pass;for(let i=0;i<1500;i++)x=hash_(x);return x}
function secret_(){return uuid().replace(/-/g,'')+uuid().replace(/-/g,'')}
function audit_(actor,action,details){add_('AuditLog',{id:uuid(),actorId:actor||'system',action,details:JSON.stringify(details||{}).slice(0,1000),createdAt:now()})}
function setupDatabase(){
 let id=PROPS.getProperty('SPREADSHEET_ID');
 let ss=id?SpreadsheetApp.openById(id):SpreadsheetApp.create('FUTBOLERO DIGITAL | DATOS');
 if(!id)PROPS.setProperty('SPREADSHEET_ID',ss.getId());
 for(const [name,head] of Object.entries(DB)){let sh=ss.getSheetByName(name)||ss.insertSheet(name);if(sh.getLastRow()===0){sh.appendRow(head);sh.setFrozenRows(1)}}
 Logger.log('HOJA: '+ss.getUrl());
 return ss.getUrl();
}
/** Run ONCE manually from editor, changing the arguments in the editor invocation. */
function bootstrapAdmin(){
 const email=PROPS.getProperty('BOOTSTRAP_EMAIL'),password=PROPS.getProperty('BOOTSTRAP_PASSWORD');
 if(!email||!password)throw Error('Configura BOOTSTRAP_EMAIL y BOOTSTRAP_PASSWORD en Script Properties');
 if(password.length<12)throw Error('Contraseña inicial: mínimo 12 caracteres');
 if(rows_('Users').some(u=>u.role==='admin'))throw Error('Ya existe un administrador');
 const salt=secret_();
 const id=uuid();
 add_('Users',{id,email:email.trim().toLowerCase(),name:'Administrador',salt,passwordHash:pwHash_(password,salt),role:'admin',status:'active',createdAt:now(),failedAttempts:0,lockedUntil:''});
 PROPS.deleteProperty('BOOTSTRAP_PASSWORD');
 audit_(id,'bootstrap_admin',{email});
 return 'Administrador creado';
}
function user_(token){
 if(typeof token!=='string'||token.length<30)throw Error('Sesión requerida');
 const th=hash_(token),s=rows_('Sessions').find(x=>x.tokenHash===th&&Date.parse(x.expiresAt)>Date.now());
 if(!s)throw Error('Sesión inválida o vencida');
 const u=rows_('Users').find(x=>x.id===s.userId&&x.status==='active');
 if(!u)throw Error('Usuario desactivado');
 return u;
}
function publicUser_(u){return {id:u.id,name:u.name,email:u.email,role:u.role}}
function requireAdmin_(token){const u=user_(token);if(u.role!=='admin')throw Error('Permiso denegado');return u}
function register_(a){
 const code=String(a.code||'').trim().toUpperCase(),email=String(a.email||'').trim().toLowerCase(),name=String(a.name||'').trim(),pass=String(a.password||'');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||name.length<2||name.length>70||pass.length<12||code.length<8)throw Error('Verifica nombre, correo, contraseña (mínimo 12) y código');
 if(rows_('Users').some(u=>u.email===email))throw Error('No es posible completar el registro con ese correo');
 const inv=rows_('Invitations').find(x=>x.codeHash===hash_(code)&&x.status==='active'&&Number(x.used)<Number(x.maxUses)&&Date.parse(x.expiresAt)>Date.now());
 if(!inv)throw Error('Invitación inválida, agotada o vencida');
 const salt=secret_(),id=uuid();
 add_('Users',{id,email,name,salt,passwordHash:pwHash_(pass,salt),role:'player',status:'active',createdAt:now(),failedAttempts:0,lockedUntil:''});
 patch_('Invitations',inv.__row,{used:Number(inv.used)+1});
 audit_(id,'register',{invitationId:inv.id});
 return {registered:true};
}
function login_(a){
 const email=String(a.email||'').trim().toLowerCase(),pass=String(a.password||'');
 const u=rows_('Users').find(x=>x.email===email);
 if(!u)throw Error('Credenciales inválidas');
 if(Date.parse(u.lockedUntil||'')>Date.now())throw Error('Cuenta bloqueada temporalmente');
 if(u.status!=='active'||pwHash_(pass,u.salt)!==u.passwordHash){
  const n=Number(u.failedAttempts||0)+1;
  patch_('Users',u.__row,{failedAttempts:n>=5?0:n,lockedUntil:n>=5?new Date(Date.now()+15*60000).toISOString():''});
  throw Error('Credenciales inválidas');
 }
 patch_('Users',u.__row,{failedAttempts:0,lockedUntil:''});
 const token=secret_(),exp=new Date(Date.now()+7*86400000).toISOString();
 add_('Sessions',{id:uuid(),userId:u.id,tokenHash:hash_(token),expiresAt:exp,createdAt:now()});
 return {token,user:publicUser_(u),expiresAt:exp};
}
function runAction(action,args){
 args=args||{};
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  if(action==='ping')return {ok:true,version:'1.0'};
  if(action==='register')return register_(args);
  if(action==='login')return login_(args);
  if(action==='me')return {user:publicUser_(user_(args.token))};
  if(action==='logout'){const u=user_(args.token);const s=rows_('Sessions').find(x=>x.tokenHash===hash_(args.token));if(s)sheet_('Sessions').deleteRow(s.__row);return {ok:true}}
  if(action==='createInvitation'){
   const u=requireAdmin_(args.token),max=Math.min(50,Math.max(1,Number(args.maxUses)||1)),days=Math.min(90,Math.max(1,Number(args.days)||7));
   const code=secret_().slice(0,16).toUpperCase();
   add_('Invitations',{id:uuid(),codeHash:hash_(code),createdBy:u.id,expiresAt:new Date(Date.now()+days*86400000).toISOString(),maxUses:max,used:0,status:'active',createdAt:now()});
   audit_(u.id,'create_invitation',{max,days});
   return {code,days,maxUses:max,notice:'Copia ahora el código; no se puede recuperar después'};
  }
  if(action==='listInvitations'){
   requireAdmin_(args.token);
   return {invitations:rows_('Invitations').map(x=>({id:x.id,expiresAt:x.expiresAt,maxUses:x.maxUses,used:x.used,status:x.status}))};
  }
  if(action==='revokeInvitation'){
   const u=requireAdmin_(args.token),i=rows_('Invitations').find(x=>x.id===args.id);
   if(!i)throw Error('Invitación no encontrada');patch_('Invitations',i.__row,{status:'revoked'});audit_(u.id,'revoke_invitation',{id:i.id});return {ok:true};
  }
  if(action==='listUsers'){
   requireAdmin_(args.token);
   return {users:rows_('Users').map(u=>({...publicUser_(u),status:u.status,createdAt:u.createdAt}))};
  }
  if(action==='setUserStatus'){
   const admin=requireAdmin_(args.token),u=rows_('Users').find(x=>x.id===args.id);
   if(!u||u.role==='admin'||!['active','disabled'].includes(args.status))throw Error('Operación no permitida');
   patch_('Users',u.__row,{status:args.status});audit_(admin.id,'set_user_status',{id:u.id,status:args.status});return {ok:true};
  }
  throw Error('Acción no admitida');
 }finally{lock.releaseLock()}
}
function doGet(){return HtmlService.createHtmlOutputFromFile('Bridge').setTitle('Futbolero Digital · Conexión').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)}
