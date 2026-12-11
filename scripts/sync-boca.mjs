import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const LEAGUES=[
 {slug:'arg.1',id:1001,name:'Liga Argentina'},
 {slug:'arg.copa',id:1002,name:'Copa Argentina'},
 {slug:'conmebol.libertadores',id:1003,name:'Copa Libertadores'},
 {slug:'conmebol.sudamericana',id:1004,name:'Copa Sudamericana'},
 // Candidate ESPN identifiers: optional until validated by the provider.
 {slug:'arg.supercopa',id:1005,name:'Supercopa Argentina',optional:true},
 {slug:'arg.trofeo-de-campeones',id:1006,name:'Trofeo de Campeones',optional:true},
 {slug:'arg.supercopa-internacional',id:1007,name:'Supercopa Internacional',optional:true},
 {slug:'arg.recopa-de-campeones',id:1008,name:'Recopa de Campeones',optional:true},
 {slug:'conmebol.recopa',id:1009,name:'Recopa Sudamericana',optional:true},
 {slug:'fifa.intercontinental',id:1010,name:'Copa Intercontinental FIFA',optional:true},
 {slug:'fifa.cwc',id:1011,name:'Mundial de Clubes FIFA',optional:true}
];
export class SyncError extends Error{constructor(code,message){super(message);this.code=code;}}
const isBoca=team=>/\bboca\s+juniors\b/i.test([team?.displayName,team?.name,team?.shortDisplayName].filter(Boolean).join(' '));
const TEAM_NAMES=new Map([['5','Boca Juniors'],['7632','Atlético Mineiro']]);
export const displayTeamName=team=>TEAM_NAMES.get(String(team?.id))??({'Atlético-MG':'Atlético Mineiro','Atlético MG':'Atlético Mineiro'}[team?.displayName]??team?.displayName??team?.name??'');
const addDays=(date,n)=>new Date(date.getTime()+n*86400000);
// ESPN exposes the competition phase in different fields depending on the tournament.
const phaseText=value=>typeof value==='string'?value.trim():typeof value?.text==='string'?value.text.trim():typeof value?.displayName==='string'?value.displayName.trim():typeof value?.name==='string'?value.name.trim():'';
export const eventRound=event=>{
 const competition=event.competitions?.[0];
 const raw=[competition?.type,competition?.round,competition?.stage,event?.week,event?.round,event?.season?.type,event?.season?.slug].map(phaseText).find(Boolean)??'';
 // Normalizar y traducir rounds
 const normalized=raw
  .replace(/---+/g, ' · ')
  .replace(/-/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

 // Traducir fases eliminatorias
 const roundTranslations={
  'round of 16': 'Octavos de final',
  'round of 8': 'Cuartos de final',
  'quarterfinals': 'Cuartos de final',
  'quarterfinal': 'Cuartos de final',
  'semifinals': 'Semifinal',
  'semifinal': 'Semifinal',
  'final': 'Final',
  'round of 32': 'Treintaidosavos',
  'round of 4': 'Semifinal'
 };

 for(const[key,val]of Object.entries(roundTranslations)){
  if(normalized.includes(key))return val;
 }

 // Torneo clausura con fase específica
 if(normalized.includes('clausura') && normalized.includes('round')){
  return 'Torneo Clausura';
 }
 if(normalized.includes('clausura')){
  return 'Torneo Clausura';
 }

 return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};
export function eventBroadcasts(event){
 const sources=[...(Array.isArray(event.broadcasts)?event.broadcasts:[]),...(Array.isArray(event.competitions?.[0]?.broadcasts)?event.competitions[0].broadcasts:[])];
 return [...new Set(sources.flatMap(b=>[...(Array.isArray(b.names)?b.names:[]),b.name,b.shortName].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim())))];
}
export function normalizeEvents(events,league){
 if(!Array.isArray(events))throw new SyncError('INVALID_RESPONSE','ESPN no devolvió una lista de eventos.');
 return events.flatMap(event=>{
  const competition=event.competitions?.[0];
  const sides=competition?.competitors??[];
  const home=sides.find(s=>s.homeAway==='home');
  const away=sides.find(s=>s.homeAway==='away');
  if(!home||!away||!isBoca(home.team)&&!isBoca(away.team))return [];
  if(!event.id||!event.date||!Number.isFinite(Date.parse(event.date)))throw new SyncError('INVALID_FIXTURE','Partido de ESPN incompleto.');
  const state=competition.status?.type??event.status?.type??{};
  const completed=state.completed===true||state.name==='STATUS_FINAL';
  const status=completed?'FT':state.state==='in'?'LIVE':state.state==='pre'?'NS':'TBD';
  const score=side=>{const n=Number(side.score);return side.score==null||side.score===''||!Number.isFinite(n)?null:n;};
  // Scoreboard may expose goals as details; keep only confirmed, named scoring events.
  const goals=sides.flatMap(side=>{
   const details=Array.isArray(side.details)?side.details:[];
   return details
    .filter(detail=>/goal/i.test(String(detail.type?.text??detail.type??''))&&!/own goal/i.test(String(detail.type?.text??detail.type??'')))
    .map(detail=>{
     const athletes=Array.isArray(detail.athletes)?detail.athletes:[];
     return{
      team:side.homeAway,
      player:String(athletes[0]?.athlete?.displayName??detail.athlete?.displayName??'').trim(),
      minute:String(detail.clock?.displayValue??detail.clock??'').trim(),
      type:String(detail.type?.text??'').trim()||undefined,
      assist:athletes.length>1?String(athletes[1]?.athlete?.displayName??'').trim():undefined
     };
    });
  }).filter(goal=>goal.player);
  const clock=state.state==='in'?String(competition.status?.displayClock??event.status?.displayClock??'').trim():'';
  return [{id:`espn:${league.slug}:${event.id}`,date:event.date,status,statusLabel:({'Scheduled':'Programado','Postponed':'Postergado','Canceled':'Cancelado','Cancelled':'Cancelado','In Progress':'En juego','Halftime':'Entretiempo'}[state.description]??state.description??(completed?'Finalizado':'Por confirmar')),leagueId:league.id,season:Number(event.season?.year) || new Date(event.date).getUTCFullYear(),cup:league.name,round:eventRound(event),home:displayTeamName(home.team),away:displayTeamName(away.team),homeId:home.team?.id??null,awayId:away.team?.id??null,homeLogo:home.team?.logos?.[0]?.href??home.team?.logo??null,awayLogo:away.team?.logos?.[0]?.href??away.team?.logo??null,homeGoals:score(home),awayGoals:score(away),venue:competition.venue?.fullName??'Estadio por confirmar',broadcasts:eventBroadcasts(event),goals,clock}];
 });
}

/**
 * Enriquece un partido con datos detallados desde el endpoint summary de ESPN.
 * Solo se llama para partidos finalizados y una vez por día.
 */
export async function enrichFixture(fixture,request=fetch){
 if(fixture.status!=='FT' || !String(fixture.id).startsWith('espn:'))return fixture;

 const match=String(fixture.id).match(/^espn:([^:]+):(\d+)$/);
 if(!match)return fixture;
 const[,leagueSlug,eventId]=match;

 try{
  const url=`https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueSlug}/summary?event=${eventId}`;
  const response=await request(url,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)return fixture;

  const data=await response.json();

  // Extraer goles desde keyEvents (más detallado que scoreboard)
  const keyEvents=Array.isArray(data.keyEvents)?data.keyEvents:[];
  const enrichedGoals=keyEvents
   .filter(e=>e.scoringPlay===true)
   .map(e=>{
    const participants=Array.isArray(e.participants)?e.participants:[];
    const athlete=participants[0]?.athlete;
    const assistAthlete=participants[1]?.athlete;
    return{
     team:e.team?.id===String(fixture.homeId)?'home':'away',
     player:String(athlete?.displayName??'').trim(),
     minute:String(e.clock?.displayValue??'').trim(),
     type:e.type?.text||undefined,
     assist:assistAthlete?String(assistAthlete.displayName).trim():undefined
    };
   })
   .filter(g=>g.player);

  // Si encontramos goles en keyEvents, usar esos (son más completos)
  const goals=enrichedGoals.length>0?enrichedGoals:fixture.goals;

  // Extraer estadísticas avanzadas
  const boxscore=Array.isArray(data.boxscore?.teams)?data.boxscore.teams:[];
  const extractStats=teamId=>{
   const teamData=boxscore.find(t=>String(t.team?.id)===String(teamId));
   if(!teamData?.statistics)return{};
   const get=(...names)=>teamData.statistics.find(s=>names.includes(s.name))?.displayValue;
   const parseNum=v=>v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
   return{
    possession:parseNum(get('possessionPct')),
    shots:parseNum(get('totalShots')),
    shotsOnTarget:parseNum(get('shotsOnTarget')),
    corners:parseNum(get('wonCorners')),
    fouls:parseNum(get('foulsCommitted')),
    yellowCards:parseNum(get('yellowCards')),
    redCards:parseNum(get('redCards'))
   };
  };

  const homeStats=extractStats(fixture.homeId);
  const awayStats=extractStats(fixture.awayId);

  // Extraer alineaciones básicas
  const rosters=Array.isArray(data.rosters)?data.rosters:[];
  const extractLineup=teamId=>{
   const roster=rosters.find(r=>String(r.team?.id)===String(teamId));
   if(!roster?.roster)return null;
   return{
    formation:roster.formation?.value||undefined,
    starters:roster.roster.filter(p=>p.starter).map(p=>({
     name:p.athlete?.displayName||'',
     position:p.position?.displayName||undefined,
     number:p.jersey||undefined
    }))
   };
  };

  const homeLineup=extractLineup(fixture.homeId);
  const awayLineup=extractLineup(fixture.awayId);

  // Construir fixture enriquecido
  const enriched={...fixture,goals};

  if(Object.values(homeStats).some(v=>v!=null)||Object.values(awayStats).some(v=>v!=null)){
   enriched.stats={
    home:Object.values(homeStats).some(v=>v!=null)?homeStats:undefined,
    away:Object.values(awayStats).some(v=>v!=null)?awayStats:undefined
   };
  }

  if(homeLineup?.starters?.length||awayLineup?.starters?.length){
   enriched.lineups={
    home:homeLineup,
    away:awayLineup
   };
  }

  return enriched;
 }catch{
  // Si falla la consulta detallada, devolver fixture sin cambios
  return fixture;
 }
}


const sportscoreNames=name=>String(name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\b(ca|club|atletico|mg|lp)\b/g,'').replace(/\s+/g,' ').trim();
const sportscoreLeagues={1001:'argentina-division-1',1002:'copa-argentina',1003:'conmebol-copa-libertadores',1004:'conmebol-copa-sudamericana'};


async function sportWidget(request,path){
 const r=await request('https://sportscore.com/api/widget/'+path,{signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.json();
}
export function sportTables(body){
 return (Array.isArray(body?.tables)?body.tables:[]).flatMap(t=>{
  if(!Array.isArray(t.rows)||!t.rows.length)return [];
  const num=v=>v!=null&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
  const rows=t.rows.filter(r=>r.team&&r.team_slug&&num(r.pos)>0&&num(r.pts)!==null).map(r=>({rank:num(r.pos),teamId:r.team_slug==='boca-juniors'?5:'sportscore:'+r.team_slug,name:r.team,points:num(r.pts),played:num(r.p),goalDiff:num(r.gd)}));
  return rows.length===t.rows.length?[{name:t.group||'Tabla',rows}]:[];
 });
}
export function bracketWinner(body,season,now){
 if(Number(body.season?.year??body.season)!==season)return null;
 const finals=(body.rounds??[]).filter(r=>/^final$/i.test(r.name??''));
 if(finals.length!==1||finals[0].matchups?.length!==1)return null;
 const m=finals[0].matchups[0], date=Date.parse(m.time??m.date);
 if(!Number.isFinite(date)||date>now.getTime()||!['home','away'].includes(m.winner)||!['finished','completed'].includes(m.status))return null;
 const side=m.winner,slug=m[side+'_slug'];
 if(!slug||!m[side])return null;
 return {id:slug==='boca-juniors'?'5':'sportscore:'+slug,name:m[side],logo:m[side+'_logo']??null,wonAt:new Date(date).toISOString(),source:'SportScore'};
}
async function complementTablesAndTrophies(competitions,trophies,request,season,now){
 for(const competition of competitions){
  const slug=sportscoreLeagues[competition.id];
  if(!slug||competition.tables?.length||competition.id===1002)continue;
  try{
   const body=await sportWidget(request,'standings/?sport=football&slug='+slug);
   // Do not import a table of an unknown season.
   if(Number(body.season?.year??body.season)!==season)continue;
   const tables=sportTables(body);
   if(tables.length){competition.tables=tables;competition.standingsAvailable=true;competition.standingsSource='SportScore';}
  }catch(error){console.warn('SportScore standings:',error.message);}
 }
 for(const [key,slug] of Object.entries({copaArgentina:'copa-argentina',apertura:'argentina-apertura',clausura:'argentina-clausura',trofeo:'argentina-trofeo-de-campeones',supercopa:'argentina-supercopa',internacional:'argentina-supercopa-internacional'})){
  if(trophies[key]?.logo)continue;
  try{const winner=bracketWinner(await sportWidget(request,'bracket/?sport=football&slug='+slug),season,now);if(winner&&(!trophies[key]||sportscoreNames(trophies[key].name)===sportscoreNames(winner.name)))trophies[key]=trophies[key]?{...trophies[key],logo:winner.logo}:winner;}catch(error){console.warn('SportScore bracket:',error.message);}
 }
}

export function mergeSportScoreMatches(fixtures,matches,season,now){
 const names=sportscoreNames;
 const score=v=>v!=null&&v!==''&&Number.isInteger(Number(v))&&Number(v)>=0?Number(v):null;
 for(const m of matches){
  const leagueId=Number(Object.keys(sportscoreLeagues).find(k=>sportscoreLeagues[k]===m.competition_slug));
  const league=LEAGUES.find(l=>l.id===leagueId), date=Date.parse(m.time);
  if(!league||!Number.isFinite(date)||new Date(date).getUTCFullYear()!==season||!['finished','upcoming'].includes(m.status))continue;
  if(![m.home_slug,m.away_slug].includes('boca-juniors')||!m.home||!m.away)continue;
  const h=score(m.home_score),a=score(m.away_score);
  if(m.status==='finished'&&(h===null||a===null||date>now.getTime()))continue;
  if(m.status==='upcoming'&&date<now.getTime())continue;
  const same=fixtures.filter(f=>f.leagueId===leagueId&&names(f.home)===names(m.home)&&names(f.away)===names(m.away)&&Math.abs(Date.parse(f.date)-date)<=86400000);
  if(same.length===1){
   const f=same[0];
   if(m.status==='finished'&&f.status!=='FT'&&Math.abs(Date.parse(f.date)-date)<=3600000){f.status='FT';f.statusLabel='Finalizado';f.homeGoals=h;f.awayGoals=a;f.resultSource='SportScore';}
   f.homeLogo ||= m.home_logo; f.awayLogo ||= m.away_logo;
   continue;
  }
  if(same.length||fixtures.some(f=>f.leagueId===leagueId&&Math.abs(Date.parse(f.date)-date)<=86400000))continue;
  const id=String(m.url??'').match(/\/([a-z0-9]+)\/$/)?.[1];
  if(!id)continue;
  fixtures.push({id:'sportscore:'+id,date:new Date(date).toISOString(),season,leagueId,cup:league.name,round:'',status:m.status==='finished'?'FT':'NS',statusLabel:m.status==='finished'?'Finalizado':'Programado',home:m.home,away:m.away,homeId:m.home_slug==='boca-juniors'?'5':'sportscore:'+m.home_slug,awayId:m.away_slug==='boca-juniors'?'5':'sportscore:'+m.away_slug,homeLogo:m.home_logo,awayLogo:m.away_logo,homeGoals:m.status==='finished'?h:null,awayGoals:m.status==='finished'?a:null,venue:'Estadio por confirmar',goals:[],resultSource:'SportScore'});
 }
 return fixtures;
}
async function sportScoreTeam(request){
 const r=await request('https://sportscore.com/api/widget/team/?sport=football&slug=boca-juniors&limit=30',{signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const d=await r.json();
 if(!Array.isArray(d.matches))throw Error('invalid matches');
 return d.matches;
}

export async function enrichFromSportScore(fixtures,request=fetch,now=new Date(),teamMatches){
 const candidates=fixtures.filter(f=>f.status==='FT'&&Date.parse(f.date)>now.getTime()-30*86400000&&Number.isInteger(f.homeGoals)&&Number.isInteger(f.awayGoals)&&((f.homeGoals+f.awayGoals>0&&!f.goals?.length)||!f.stats)&&sportscoreLeagues[f.leagueId]).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5);
 if(!candidates.length)return 0;
 let enriched=0;
 const get=async(path)=>{
  const res=await request('https://sportscore.com/api/widget/'+path,{signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  return res.json();
 };
 const matchesFixture=(m,f)=>m?.status==='finished'&&m.competition_slug===sportscoreLeagues[f.leagueId]&&Math.abs(Date.parse(m.time)-Date.parse(f.date))<=3600000&&sportscoreNames(m.home)===sportscoreNames(f.home)&&sportscoreNames(m.away)===sportscoreNames(f.away)&&m.home_score!=null&&m.away_score!=null&&Number(m.home_score)===f.homeGoals&&Number(m.away_score)===f.awayGoals;
 try{
  const data={matches:teamMatches??await sportScoreTeam(request)};
  if(!Array.isArray(data.matches))throw Error('invalid matches');
  for(const f of candidates){
   const matches=data.matches.filter(m=>matchesFixture(m,f));
   if(matches.length!==1)continue;
   const id=String(matches[0].url??'').match(/\/([a-z0-9]+)\/$/)?.[1];
   if(!id)continue;
   try{
    const detail=await get('match/?sport=football&id='+encodeURIComponent(id));
    const m=detail.match;
    if(!matchesFixture(m,f))continue;
    if(m.stats&&typeof m.stats==='object'&&!Array.isArray(m.stats)){
     const keys={possession:'possession',shots:'shots',shotsOnTarget:'shots_on_target',corners:'corners',fouls:'fouls',yellowCards:'yellow_cards',redCards:'red_cards'};
     for(const side of ['home','away']){
      const stats={...f.stats?.[side]};
      for(const [key,providerKey] of Object.entries(keys)){
       const raw=m.stats[side]?.[providerKey];
       const value=raw==null||raw===''?NaN:Number(String(raw).replace(/%$/,''));
       if(stats[key]==null&&Number.isFinite(value)&&value>=0&&(key!=='possession'||value<=100))stats[key]=value;
      }
      if(Object.keys(stats).length)f.stats={...f.stats,[side]:stats};
     }
    }
    if(f.goals?.length||!Array.isArray(m.incidents))continue;
    const goals=m.incidents.filter(i=>i.is_goal===true&&['home','away'].includes(i.side)&&typeof i.player==='string'&&i.player.trim()&&Number.isInteger(i.time)&&i.time>=0).map(i=>({team:i.side,player:i.player.trim(),minute:String(i.time),type:i.type||'Goal'}));
    if(goals.filter(g=>g.team==='home').length!==f.homeGoals||goals.filter(g=>g.team==='away').length!==f.awayGoals)continue;
    f.goals=goals;
    enriched++;
   }catch(error){console.warn('SportScore detail unavailable:',error.message);}
  }
 }catch(error){console.warn('SportScore unavailable:',error.message);}
 console.log('SportScore: '+enriched+' matches enriched');
 return enriched;
}


const trophyKeys={'arg.copa':'copaArgentina','arg.trofeo-de-campeones':'trofeo','arg.supercopa':'supercopa','arg.supercopa-internacional':'internacional','arg.recopa-de-campeones':'recopa'};
export function collectTrophies(events,slug,season,now){
 const result={};
 for(const e of events){
  const m=e.competitions?.[0], date=Date.parse(e.date);
  if(!Number.isFinite(date)||date>now.getTime()||Number(e.season?.year??new Date(date).getUTCFullYear())!==season)continue;
  if(!(m?.status?.type?.completed===true||e.status?.type?.completed===true))continue;
  const phase=[m?.type,m?.round,m?.stage,e.round,e.season?.type,e.season?.slug].map(phaseText).join(' ').replace(/-/g,' ').toLowerCase();
  if(!/\bfinal\b/.test(phase)||/semi|quarter|cuartos|octavos|round of|ida|vuelta|leg/.test(phase))continue;
  const key=slug==='arg.1'?(/apertura/.test(phase)?'apertura':/clausura/.test(phase)?'clausura':null):trophyKeys[slug];
  const sides=m?.competitors??[], winners=sides.filter(s=>s.winner===true);
  if(!key||sides.length!==2||winners.length!==1)continue;
  const t=winners[0].team;
  if(!t?.id||!displayTeamName(t))continue;
  result[key]={id:String(t.id),name:displayTeamName(t),logo:t.logos?.[0]?.href??t.logo??null,wonAt:new Date(date).toISOString(),source:'ESPN'};
 }
 return result;
}

export function editorialFixtures(season){
 if(season!==2027)return [];
 return [{
  id:'editorial:copa-argentina:2027-boca-debut',
  date:'2027-01-20T12:00:00.000Z',
  dateConfirmed:false,
  status:'TBD',
  statusLabel:'Fecha estimada; horario y rival por confirmar',
  leagueId:1002,
  season:2027,
  cup:'Copa Argentina',
  round:'Primera ronda',
  home:'Boca Juniors',
  away:'Rival por confirmar',
  homeId:5,
  awayId:'TBD',
  homeLogo:'https://a.espncdn.com/i/teamlogos/soccer/500/5.png',
  awayLogo:null,
  homeGoals:null,
  awayGoals:null,
  venue:'Estadio por confirmar',
  broadcasts:[],
  goals:[],
  clock:''
 }];
}
export function normalizeStandings(body){
 const groups=Array.isArray(body?.children)&&body.children.length?body.children:[body];
 return groups.flatMap((group,index)=>{
  const entries=group?.standings?.entries;
  if(!Array.isArray(entries)||!entries.length)return [];
  const rows=entries.map((entry,i)=>{
   const stats=entry.stats??[];
   const stat=(...names)=>stats.find(v=>names.includes(v.name)||names.includes(v.type));
   const num=(...names)=>{const v=stat(...names)?.value;return v==null||!Number.isFinite(Number(v))?null:Number(v)};
   return {rank:num('rank','position')??i+1,teamId:entry.team?.id??'',name:displayTeamName(entry.team),points:num('points','point'),played:num('gamesPlayed','matchesPlayed'),goalDiff:num('pointDifferential','goalDifference','goalDifferential')};
  }).filter(row=>row.name).sort((a,b)=>a.rank-b.rank);
  return [{name:group.name??group.displayName??('Tabla '+(index+1)),rows}];
 });
}
async function atomic(path,value){await writeFile(path+'.tmp',JSON.stringify(value,null,2)+'\n');await rename(path+'.tmp',path);}
export async function sync({dir='public/data',now=new Date(),request=fetch,leagues=LEAGUES}={}){
 await mkdir(dir,{recursive:true});
 let previous;try{previous=JSON.parse(await readFile(dir+'/boca.json','utf8'));}catch{}
 const season=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Argentina/Buenos_Aires'}).format(now));
 const status={season,checkedAt:now.toISOString(),lastSuccessAt:previous?.updatedAt??null,source:'ESPN (API no oficial)'};
 try{
  // ESPN retired YYYYMMDD-YYYYMMDD ranges; request calendar months instead.
  const start=addDays(now,-21),months=[];
  for(let i=0;i<6;i++){
   const d=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1));
   months.push(String(d.getUTCFullYear())+String(d.getUTCMonth()+1).padStart(2,'0'));
  }
  const trophies=previous?.season===season?{...previous.trophies}:{};
  const incoming=[];let requests=0;const unavailable=[];const supported=new Set();
  for(const league of leagues){
   for(const month of months){
    const url=`https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${month}&limit=500`;
    let response;
    try{response=await request(url,{signal:AbortSignal.timeout(25000)});}
    catch{if(league.optional){unavailable.push(`${league.slug}: network error`);break;}throw new SyncError('NETWORK_ERROR',`No se pudo consultar ESPN (${league.slug}).`);}
    requests++;
    if(!response.ok){if(league.optional){unavailable.push(`${league.slug}: HTTP ${response.status}`);break;}throw new SyncError('HTTP_ERROR',`ESPN ${league.slug}: HTTP ${response.status}.`);}
    let body;try{body=await response.json();}catch{if(league.optional){unavailable.push(`${league.slug}: invalid JSON`);break;}throw new SyncError('INVALID_RESPONSE',`ESPN ${league.slug} devolvió JSON inválido.`);}
    if(!Array.isArray(body.events)){if(league.optional){unavailable.push(`${league.slug}: invalid events`);break;}throw new SyncError('INVALID_RESPONSE',`ESPN ${league.slug} no devolvió eventos.`);}
    Object.assign(trophies,collectTrophies(body.events,league.slug,season,now));
    supported.add(league.slug);
    incoming.push(...normalizeEvents(body.events,league));
   }
  }
  if(!incoming.length)throw new SyncError('EMPTY_RESPONSE','No se encontraron partidos de Boca en las competiciones consultadas. Se conserva el historial.');
  const history=Array.isArray(previous?.fixtures)?previous.fixtures.filter(f=>f&&f.id!=null):[];
  const byId=new Map(history.map(f=>[String(f.id),f]));
  for(const f of incoming){const prior=byId.get(String(f.id));byId.set(String(f.id),{...prior,...f,round:f.round||prior?.round||'',goals:f.goals?.length?f.goals:(prior?.goals??f.goals)});}
  // Normalize previously saved ESPN fixtures too, without changing unrelated team names.
  for(const f of byId.values()){
   if(String(f.id).startsWith('espn:')){
    f.home=displayTeamName({id:f.homeId,displayName:f.home});
    f.away=displayTeamName({id:f.awayId,displayName:f.away});
   }
  }
  const fixtures=[...byId.values()].filter(f=>!String(f.id).startsWith('sportscore:')||![...byId.values()].some(e=>String(e.id).startsWith('espn:')&&e.leagueId===f.leagueId&&sportscoreNames(e.home)===sportscoreNames(f.home)&&sportscoreNames(e.away)===sportscoreNames(f.away)&&Math.abs(Date.parse(e.date)-Date.parse(f.date))<=86400000)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));

  // Enriquecer partidos finalizados recientes (últimos 30 días) con datos detallados
  // Limitar a máximo 5 partidos por corrida para no saturar la API
  const thirtyDaysAgo=Date.now()-30*86400000;
  const toEnrich=fixtures
   .filter(f=>f.status==='FT' && Date.parse(f.date)>thirtyDaysAgo && (!f.stats || ((Number(f.homeGoals)+Number(f.awayGoals)>0) && !f.goals?.length)))
   .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
   .slice(0,5);

  if(toEnrich.length>0){
   console.log(`Enriqueciendo ${toEnrich.length} partidos finalizados...`);
   for(const fixture of toEnrich){
    const idx=fixtures.findIndex(f=>f.id===fixture.id);
    if(idx!==-1){
     fixtures[idx]=await enrichFixture(fixture,request);
     requests++; // Contar requests adicionales
    }
   }
  }

  let sportMatches;
  try{
   sportMatches=await sportScoreTeam(request);
   mergeSportScoreMatches(fixtures,sportMatches,season,now);
   fixtures.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
   console.log('SportScore team: '+sportMatches.length+' matches received');
  }catch(error){console.warn('SportScore team unavailable:',error.message);}
  if(sportMatches)await enrichFromSportScore(fixtures,request,now,sportMatches);
  for(const editorial of editorialFixtures(season))if(!fixtures.some(f=>String(f.id)===editorial.id))fixtures.push(editorial);
  fixtures.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const competitions=Array.isArray(previous?.competitions)?[...previous.competitions]:[];
  for(const league of leagues){
   if(!competitions.some(c=>c.id===league.id))competitions.push({id:league.id,name:league.name,type:'Cup',country:league.slug.startsWith('conmebol')?'South America':'Argentina',standingsAvailable:false,tables:[]});
  }
  // Standings are best-effort: cup knockouts and unsupported leagues may not expose tables.
  for(const league of leagues){
   const competition=competitions.find(c=>c.id===league.id);
   if(!competition)continue;
   try{
    const response=await request(`https://site.api.espn.com/apis/v2/sports/soccer/${league.slug}/standings?season=${season}`,{signal:AbortSignal.timeout(12000)});
    if(!response.ok)continue;
    const body=await response.json();
    if(body?.season?.year!=null&&Number(body.season.year)!==season)continue;
    if(league.id===1001){
     for(const group of body.children??[]){
      if(!/tabla anual|annual table|aggregate table/i.test(group.name??group.displayName??'')||group.status?.type?.completed!==true)continue;
      const winner=group.standings?.entries?.find(e=>e.stats?.some(s=>['rank','position'].includes(s.name)&&Number(s.value)===1));
      const t=winner?.team;
      if(t?.id&&displayTeamName(t))trophies.ligaAnual={id:String(t.id),name:displayTeamName(t),logo:t.logos?.[0]?.href??t.logo??null,source:'ESPN'};
     }
    }
    const tables=normalizeStandings(body);
    competition.tables=tables;
    competition.standingsAvailable=tables.length>0;
   }catch{ /* Keep fixture synchronization working when standings are unavailable. */ }
  }
  if(sportMatches)await complementTablesAndTrophies(competitions,trophies,request,season,now);
  const data={trophies,schemaVersion:1,source:'ESPN (API no oficial)',season,teamId:5,updatedAt:now.toISOString(),fixtures,competitions};
  await atomic(dir+'/boca.json',data);
  await atomic(dir+'/sync-status.json',{...status,lastSuccessAt:data.updatedAt,ok:true,code:null,message:'Partidos y resultados actualizados desde ESPN.',requests,received:incoming.length,availableLeagues:[...supported],unavailableLeagues:unavailable});
  return data;
 }catch(error){
  // A provider outage must not erase the last verified ESPN snapshot.
  if(previous?.season===season&&Array.isArray(previous.fixtures)&&previous.fixtures.length){
   try{
    const matches=await sportScoreTeam(request);
    const fixtures=structuredClone(previous.fixtures);
    mergeSportScoreMatches(fixtures,matches,season,now);
    if(JSON.stringify(fixtures)!==JSON.stringify(previous.fixtures)){
     await enrichFromSportScore(fixtures,request,now,matches);
     fixtures.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
     await atomic(dir+'/boca.json',{...previous,fixtures,updatedAt:now.toISOString()});
     console.warn('SportScore fallback saved; ESPN remains unavailable.');
    }
   }catch(fallbackError){console.warn('SportScore fallback unavailable:',fallbackError.message);}
  }
  const safe=error instanceof SyncError?error:new SyncError('SYNC_FAILED','Falló la sincronización. Se conserva el historial.');
  await atomic(dir+'/sync-status.json',{...status,ok:false,code:safe.code,message:safe.message});
  throw safe;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const data=await sync();console.log(`ESPN: ${data.fixtures.length} partidos acumulados.`);}catch(error){console.error(`${error.code}: ${error.message}`);process.exitCode=1;}
}
