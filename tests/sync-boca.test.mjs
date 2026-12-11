import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mergeSportScoreMatches,sportTables,bracketWinner,collectTrophies,enrichFromSportScore,sync,normalizeEvents,normalizeStandings,displayTeamName,LEAGUES,editorialFixtures} from '../scripts/sync-boca.mjs';
const now=new Date('2026-11-15T13:00:00Z');
const event={id:'401',date:'2026-11-20T22:00:00Z',status:{type:{state:'pre',description:'Scheduled'}},competitions:[{competitors:[{homeAway:'home',team:{id:'1',displayName:'Boca Juniors'},score:null},{homeAway:'away',team:{id:'2',displayName:'River Plate'},score:null}],venue:{fullName:'La Bombonera'}}]};
const response=events=>({ok:true,json:async()=>({events})});
async function temp(fn){const dir=await mkdtemp(join(tmpdir(),'boca-test-'));try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}}
test('the successful data-update workflow triggers the Pages deployment',async()=>{const workflow=await readFile(new URL('../.github/workflows/deploy-web.yml',import.meta.url),'utf8');assert.match(workflow,/workflow_run:\s*\n\s*workflows:\s*\['Actualizar datos de Boca', 'Detectar campeonato de Boca'\]/);assert.match(workflow,/github\.event\.workflow_run\.conclusion == 'success'/);assert.match(workflow,/branches:\s*\[master\]/);});
test('adds the estimated 2027 Copa Argentina debut without inventing a kickoff',()=>{const fixtures=editorialFixtures(2027);assert.equal(fixtures.length,1);assert.equal(fixtures[0].cup,'Copa Argentina');assert.equal(fixtures[0].dateConfirmed,false);assert.equal(fixtures[0].status,'TBD');assert.equal(fixtures[0].away,'Rival por confirmar');assert.deepEqual(editorialFixtures(2026),[]);});
test('normalizes Boca games and final scores',()=>{const rows=normalizeEvents([{...event,status:{type:{completed:true}},competitions:[{...event.competitions[0],competitors:[{...event.competitions[0].competitors[0],score:'2'},{...event.competitions[0].competitors[1],score:'1'}]}]}],LEAGUES[0]);assert.equal(rows[0].status,'FT');assert.equal(rows[0].homeGoals,2);assert.equal(rows[0].awayGoals,1);});
test('ignores games not involving Boca',()=>{const e={...event,competitions:[{competitors:[{homeAway:'home',team:{displayName:'River'}},{homeAway:'away',team:{displayName:'Racing'}}]}]};assert.deepEqual(normalizeEvents([e],LEAGUES[0]),[]);});
test('queries each competition without key and retains history',()=>temp(async dir=>{await writeFile(dir+'/boca.json',JSON.stringify({fixtures:[{id:'old',date:'2026-10-01T00:00:00Z'}],competitions:[]}));const urls=[];const data=await sync({dir,now,leagues:LEAGUES.filter(l=>!l.optional),request:async url=>{urls.push(url);return response([event]);}});const scoreboardUrls=urls.filter(url=>url.includes('/scoreboard?'));const standingsUrls=urls.filter(url=>url.includes('/standings?'));assert.equal(scoreboardUrls.length,24);assert.equal(standingsUrls.length,4);assert.ok(scoreboardUrls.every(url=>/\/scoreboard\?dates=\d{6}&limit=500$/.test(url)&&!url.includes('api-sports')));assert.ok(standingsUrls.every(url=>/\/standings\?season=2026$/.test(url)));assert.ok(data.fixtures.some(f=>f.id==='old'));assert.equal(data.fixtures.length,5);assert.equal(data.competitions.length,4);}));
test('errors do not replace previous snapshot',()=>temp(async dir=>{await writeFile(dir+'/boca.json','{"old":true}');await assert.rejects(sync({dir,now,request:async()=>({ok:false,status:403})}),{code:'HTTP_ERROR'});assert.equal(await readFile(dir+'/boca.json','utf8'),'{"old":true}');}));
test('empty ESPN responses preserve history',()=>temp(async dir=>{await writeFile(dir+'/boca.json','{"old":true}');await assert.rejects(sync({dir,now,request:async()=>response([])}),{code:'EMPTY_RESPONSE'});assert.equal(await readFile(dir+'/boca.json','utf8'),'{"old":true}');}));

test('optional unavailable competitions do not interrupt sync',()=>temp(async dir=>{const data=await sync({dir,now,leagues:[LEAGUES[0],LEAGUES.find(l=>l.optional)],request:async url=>url.includes('arg.supercopa')?{ok:false,status:404}:response([event])});assert.equal(data.fixtures.length,1);const status=JSON.parse(await readFile(dir+'/sync-status.json','utf8'));assert.equal(status.ok,true);assert.ok(status.unavailableLeagues.some(s=>s.includes('arg.supercopa')));assert.equal(data.competitions.length,2);assert.ok(data.competitions.some(c=>c.name==='Supercopa Argentina'));}));

test('uses friendly Atlético Mineiro name without modifying unrelated teams',()=>{assert.equal(displayTeamName({displayName:'Atlético-MG'}),'Atlético Mineiro');assert.equal(displayTeamName({displayName:'Independiente Rivadavia'}),'Independiente Rivadavia');});

test('standings preserve actual rank and Boca beyond the first ten',()=>{
 const entries=Array.from({length:14},(_,i)=>({team:{id:i===13?'5':String(i+100),displayName:i===13?'Boca Juniors':'Equipo '+(i+1)},stats:[{name:'rank',value:i+1},{name:'points',value:30-i},{name:'gamesPlayed',value:15}]}));
 const tables=normalizeStandings({children:[{name:'Grupo A',standings:{entries}}]});
 assert.equal(tables.length,1);
 assert.equal(tables[0].rows.length,14);
 assert.equal(tables[0].rows.at(-1).rank,14);
 assert.equal(tables[0].rows.at(-1).name,'Boca Juniors');
});

test('SportScore fills missing goals only for a matching completed fixture',async()=>{
 const f={status:'FT',date:'2026-11-14T22:00:00Z',leagueId:1002,home:'Banfield',away:'Boca Juniors',homeGoals:0,awayGoals:1,goals:[]};
 const m={status:'finished',time:f.date,competition_slug:'copa-argentina',home:'CA Banfield',away:'Boca Juniors',home_score:'0',away_score:'1',url:'/football/match/example/abc123/'};
 const request=async url=>({ok:true,json:async()=>url.includes('/team/')?{matches:[m]}:{match:{...m,incidents:[{is_goal:true,side:'away',player:'Merentiel',time:81}]}}});
 assert.equal(await enrichFromSportScore([f],request,now),1);
 assert.equal(f.goals[0].player,'Merentiel');
 assert.equal(await enrichFromSportScore([f],request,now),0);
 const other={...f,goals:[],awayGoals:2};
 assert.equal(await enrichFromSportScore([other],request,now),0);
 assert.deepEqual(other.goals,[]);
 assert.equal(await enrichFromSportScore([other],async()=>{throw Error('offline')},now),0);
});

test('collects a non-Boca champion only from a confirmed final',()=>{
 const e={date:'2026-11-14T22:00:00Z',season:{year:2026},competitions:[{type:{text:'Clausura Final'},status:{type:{completed:true}},competitors:[{winner:true,team:{id:'9',displayName:'Banfield',logo:'https://example.com/crest.png'}},{winner:false,team:{id:'5',displayName:'Boca Juniors'}}]}]};
 assert.equal(collectTrophies([e],'arg.1',2026,now).clausura.name,'Banfield');
 e.competitions[0].type.text='Clausura Semifinal';
 assert.deepEqual(collectTrophies([e],'arg.1',2026,now),{});
});

test('SportScore preserves confirmed ESPN results and adds missing matches',()=>{
 const f={id:'espn:arg.1:1',leagueId:1001,date:'2026-11-14T22:00:00Z',home:'Boca Juniors',away:'Banfield',status:'FT',homeGoals:2,awayGoals:0};
 const m={competition_slug:'argentina-division-1',time:f.date,home:f.home,away:f.away,home_slug:'boca-juniors',away_slug:'banfield',status:'finished',home_score:'1',away_score:'0',url:'/football/match/example/abc123/'};
 const fixtures=[f];mergeSportScoreMatches(fixtures,[m],2026,now);assert.equal(fixtures.length,1);assert.equal(f.homeGoals,2);
 mergeSportScoreMatches(fixtures,[{...m,time:'2026-11-20T22:00:00Z',status:'upcoming',url:'/football/match/example/def456/'}],2026,now);assert.equal(fixtures.length,2);
});
test('SportScore tables normalize numeric values',()=>{assert.equal(sportTables({tables:[{group:'A',rows:[{pos:1,team:'Boca Juniors',team_slug:'boca-juniors',pts:30,p:15,gd:10}]}]})[0].rows[0].points,30);});
test('SportScore bracket rejects unverified season and accepts completed final',()=>{
 const body={season:2026,rounds:[{name:'Final',matchups:[{time:'2026-11-14T22:00:00Z',status:'finished',winner:'home',home:'Banfield',home_slug:'banfield'}]}]};
 assert.equal(bracketWinner(body,2026,now).name,'Banfield');assert.equal(bracketWinner({...body,season:undefined},2026,now),null);
});
