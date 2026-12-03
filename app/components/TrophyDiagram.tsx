import { competitionLogo } from '../utils/competitionLogo';
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';

import type { TrophyChampion as Champion } from '../types';
const boca = { name: 'Boca Juniors', id: '5' };
const belgrano = { name: 'Belgrano', id: '4' };

export function TrophyDiagram({season, champions}: {season: number; champions?: Record<string, Champion>}) {
  const known: Record<string, Champion> = season === 2026 ? {ligaAnual:boca, apertura:belgrano, copaArgentina:boca} : {};
  const winners = {...known, ...champions};
  const nodes: { x:number; y:number; w:number; title:string; detail:string; champion?:Champion }[] = [
    {x:4,y:44,w:85,title:'Liga Anual',detail:'Tabla anual',champion:winners.ligaAnual},
    {x:93,y:44,w:85,title:'Apertura',detail:'Playoffs',champion:winners.apertura},
    {x:182,y:44,w:85,title:'Clausura',detail:'Por definir',champion:winners.clausura},
    {x:271,y:44,w:85,title:'Copa Argentina',detail:'Eliminación',champion:winners.copaArgentina},
    {x:94,y:174,w:172,title:'Trofeo de Campeones',detail:'Apertura vs. Clausura',champion:winners.trofeo},
    {x:4,y:304,w:162,title:'Supercopa Internacional',detail:'Liga Anual vs. Trofeo',champion:winners.internacional},
    {x:194,y:304,w:162,title:'Supercopa Argentina',detail:'Trofeo vs. Copa Argentina',champion:winners.supercopa},
    {x:65,y:450,w:230,title:'Recopa de Campeones',detail:'Triangular de campeones',champion:winners.recopa},
  ];
  return <section style={{marginTop:32,marginBottom:24}}>
    <div className="sectionTitle"><h2>CAMINO A LOS TÍTULOS · {season}</h2></div>
    <div style={{background:'rgba(5,20,55,.78)',borderRadius:16,padding:'12px 4px',color:'#fff'}}>
      <svg viewBox="0 0 400 550" width="100%" role="img" aria-label="Diagrama de clasificación a los títulos nacionales argentinos">
        <defs><marker id="trophy-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#a5b5d2"/></marker></defs>
        <g fill="none" stroke="#a5b5d2" strokeWidth="1.3" markerEnd="url(#trophy-arrow)">
          <path d="M46.5 138 V304"/><path d="M135.5 138 V174"/><path d="M224.5 138 V174"/><path d="M313.5 138 V304"/>
          <path d="M135 268 L112 304"/><path d="M225 268 L248 304"/>
          <path d="M85 398 L125 450"/><path d="M275 398 L235 450"/>
          <path d="M356 91 H371 Q381 91 381 101 V487 Q381 497 371 497 H295" strokeDasharray="4 3"/>
        </g>
        {nodes.map(n => <g key={n.title}>
          <rect x={n.x} y={n.y} width={n.w} height="94" rx="7" fill="#102b60" stroke={n.champion?.id==='5'?'#f6cb39':'#6583b5'}/>
          {n.champion && <image x={n.x+n.w/2-16} y={n.y-24} width="32" height="32" preserveAspectRatio="xMidYMid meet" href={n.champion.id==='5'?base+'/images/boca.png':(n.champion.logo || 'https://a.espncdn.com/i/teamlogos/soccer/500/'+n.champion.id+'.png')}/>}
          {n.y===44 ? <image x={n.x+n.w/2-15} y={n.y+13} width="30" height="30" preserveAspectRatio="xMidYMid meet" href={competitionLogo(n.title==='Copa Argentina'?'Copa Argentina':'Liga Argentina') ?? undefined}/> : <g transform={`translate(${n.x+n.w/2-12} ${n.y+13})`} fill="none" stroke="#e8c76b" strokeWidth="1.5" strokeLinejoin="round"><path d="M6 2 H18 V9 Q18 16 12 16 Q6 16 6 9 Z M6 4 H2 V7 Q2 12 7 12 M18 4 H22 V7 Q22 12 17 12 M12 16 V21 M7 22 H17"/></g>}
          <text x={n.x+n.w/2} y={n.y+61} textAnchor="middle" fontSize={n.w<90?9.5:11} fontWeight="700" fill="#fff">{n.title}</text>
          <text x={n.x+n.w/2} y={n.y+76} textAnchor="middle" fontSize="9" fill="#d0dcf2">{n.champion?.name ?? n.detail}</text>
        </g>)}
      </svg>
      <p className="fineprint" style={{padding:'0 12px'}}>Las flechas representan vías de clasificación. Las copas derivadas pueden disputarse en la temporada siguiente.</p>
    </div>
  </section>;
}
