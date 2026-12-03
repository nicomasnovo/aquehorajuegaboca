import { TeamCrest } from './TeamCrest';

type Champion = { name: string; id: string };
const boca = { name: 'Boca Juniors', id: '5' };
const belgrano = { name: 'Belgrano', id: '4' };

export function TrophyDiagram() {
  const nodes: { x:number; y:number; w:number; title:string; detail:string; champion?:Champion }[] = [
    {x:4,y:44,w:85,title:'Liga Anual',detail:'Tabla anual',champion:boca},
    {x:93,y:44,w:85,title:'Apertura',detail:'Playoffs',champion:belgrano},
    {x:182,y:44,w:85,title:'Clausura',detail:'Por definir'},
    {x:271,y:44,w:85,title:'Copa Argentina',detail:'Eliminación',champion:boca},
    {x:94,y:140,w:172,title:'Trofeo de Campeones',detail:'Apertura vs. Clausura'},
    {x:4,y:236,w:162,title:'Supercopa Internacional',detail:'Liga Anual vs. Trofeo'},
    {x:194,y:236,w:162,title:'Supercopa Argentina',detail:'Trofeo vs. Copa Argentina'},
    {x:65,y:348,w:230,title:'Recopa de Campeones',detail:'Triangular de campeones'},
  ];
  return <section style={{marginTop:32,marginBottom:24}}>
    <div className="sectionTitle"><h2>CAMINO A LOS TÍTULOS · 2026</h2></div>
    <div style={{background:'rgba(5,20,55,.78)',borderRadius:16,padding:'12px 4px',color:'#fff'}}>
      <svg viewBox="0 0 400 418" width="100%" role="img" aria-label="Diagrama de clasificación a los títulos nacionales argentinos">
        <defs><marker id="trophy-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#a5b5d2"/></marker></defs>
        <g fill="none" stroke="#a5b5d2" strokeWidth="1.3" markerEnd="url(#trophy-arrow)">
          <path d="M46.5 104 V236"/><path d="M135.5 104 V140"/><path d="M224.5 104 V140"/><path d="M313.5 104 V236"/>
          <path d="M135 200 L112 236"/><path d="M225 200 L248 236"/>
          <path d="M85 296 L125 348"/><path d="M275 296 L235 348"/>
          <path d="M356 74 H371 Q381 74 381 84 V368 Q381 378 371 378 H295" strokeDasharray="4 3"/>
        </g>
        {nodes.map(n => <g key={n.title}>
          <rect x={n.x} y={n.y} width={n.w} height="60" rx="7" fill="#102b60" stroke={n.champion?.id==='5'?'#f6cb39':'#6583b5'}/>
          {n.champion && <foreignObject x={n.x+n.w/2-18} y={n.y-23} width="36" height="36">
            <div style={{width:36,height:36,display:'grid',placeItems:'center'}}><TeamCrest name={n.champion.name} id={n.champion.id} logo={'https://a.espncdn.com/i/teamlogos/soccer/500/'+n.champion.id+'.png'}/></div>
          </foreignObject>}
          <text x={n.x+n.w/2} y={n.y+27} textAnchor="middle" fontSize={n.w<90?9.5:11} fontWeight="700" fill="#fff">{n.title}</text>
          <text x={n.x+n.w/2} y={n.y+42} textAnchor="middle" fontSize="9" fill="#d0dcf2">{n.champion?.name ?? n.detail}</text>
        </g>)}
      </svg>
      <p className="fineprint" style={{padding:'0 12px'}}>Las flechas representan vías de clasificación. Las copas derivadas pueden disputarse en la temporada siguiente.</p>
    </div>
  </section>;
}
