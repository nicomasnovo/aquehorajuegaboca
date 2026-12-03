import test from 'node:test';
import assert from 'node:assert/strict';
import { CACHE_KEY, readSnapshot, saveSnapshot } from '../app/utils/snapshot-cache.mjs';
const storage = () => { const map = new Map(); return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}; };
const value = date => ({data:{schemaVersion:1,source:'ESPN (API no oficial)',teamId:5,season:2026,updatedAt:date,fixtures:[{home:'Boca',away:'Rival',date}],competitions:[]},status:{ok:true},champion:null});
test('persists and restores valid snapshot',()=>{const s=storage(),v=value('2026-12-03T00:00:00Z');assert.equal(saveSnapshot(s,v),true);assert.deepEqual(readSnapshot(s),v);});
test('rejects older and invalid snapshots',()=>{const s=storage(),v=value('2026-12-03T00:00:00Z');saveSnapshot(s,v);assert.equal(saveSnapshot(s,value('2026-12-02T00:00:00Z')),false);assert.equal(saveSnapshot(s,{data:{},status:{}}),false);assert.deepEqual(readSnapshot(s),v);});
test('corrupt or unavailable storage is harmless',()=>{const s=storage();s.setItem(CACHE_KEY,'{');assert.equal(readSnapshot(s),null);const denied={getItem(){throw Error()},setItem(){throw Error()}};assert.equal(readSnapshot(denied),null);assert.equal(saveSnapshot(denied,value('2026-12-03T00:00:00Z')),false);});
