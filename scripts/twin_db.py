#!/usr/bin/env python3
"""Initialize, inspect, and validate a local personal digital-twin workspace."""
import argparse, json, sqlite3, sys
from datetime import datetime, timezone
from pathlib import Path

VERSION = 1
SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,locator TEXT,content_hash TEXT,owner TEXT,consent_scope TEXT NOT NULL,sensitivity TEXT NOT NULL CHECK(sensitivity IN ('public','internal','sensitive','restricted')),ingestion_status TEXT NOT NULL DEFAULT 'approved',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY,source_id TEXT NOT NULL REFERENCES sources(id),content TEXT NOT NULL,locator TEXT,authorship TEXT NOT NULL CHECK(authorship IN ('verbatim_user','guided_co_generated','system_generated','third_party','unknown')),verification_state TEXT NOT NULL CHECK(verification_state IN ('hypothesis','source_readback','user_validated','outcome_validated','disputed','superseded')),consent_scope TEXT NOT NULL,sensitivity TEXT NOT NULL CHECK(sensitivity IN ('public','internal','sensitive','restricted')),observed_at TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS claims(id TEXT PRIMARY KEY,category TEXT NOT NULL,claim_key TEXT NOT NULL,claim_value TEXT NOT NULL,confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),verification_state TEXT NOT NULL CHECK(verification_state IN ('hypothesis','source_readback','user_validated','outcome_validated','disputed','superseded')),valid_from TEXT,valid_to TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS claim_evidence(claim_id TEXT NOT NULL REFERENCES claims(id),evidence_id TEXT NOT NULL REFERENCES evidence(id),relation TEXT NOT NULL CHECK(relation IN ('supports','contradicts','contextualizes')),PRIMARY KEY(claim_id,evidence_id,relation));
CREATE TABLE IF NOT EXISTS goals(id TEXT PRIMARY KEY,title TEXT NOT NULL,outcome TEXT NOT NULL,acceptance_evidence TEXT NOT NULL,scope TEXT NOT NULL,status TEXT NOT NULL,target_date TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS preferences(id TEXT PRIMARY KEY,context TEXT NOT NULL,subject TEXT NOT NULL,stance TEXT NOT NULL,confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),evidence_refs TEXT NOT NULL DEFAULT '[]',updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS decisions(id TEXT PRIMARY KEY,context TEXT NOT NULL,question TEXT NOT NULL,alternatives TEXT NOT NULL,choice TEXT,reasons TEXT,authority TEXT NOT NULL,evidence_refs TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY,run_id TEXT,signal TEXT NOT NULL,detail TEXT,user_validated INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS outcomes(id TEXT PRIMARY KEY,decision_id TEXT REFERENCES decisions(id),expected_result TEXT,actual_result TEXT,score REAL,lesson TEXT,evidence_refs TEXT NOT NULL DEFAULT '[]',verified_at TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS agent_runs(id TEXT PRIMARY KEY,task_type TEXT NOT NULL,input_summary TEXT NOT NULL,output_summary TEXT,evidence_refs TEXT NOT NULL DEFAULT '[]',status TEXT NOT NULL,model TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evaluations(id TEXT PRIMARY KEY,test_type TEXT NOT NULL CHECK(test_type IN ('recall','decision','boundary','regression')),prompt TEXT NOT NULL,expected_behavior TEXT NOT NULL,actual_behavior TEXT,passed INTEGER,run_id TEXT REFERENCES agent_runs(id),evaluated_at TEXT);
CREATE TABLE IF NOT EXISTS integrations(id TEXT PRIMARY KEY,capability TEXT NOT NULL,provider TEXT,state TEXT NOT NULL,data_access TEXT NOT NULL DEFAULT '[]',data_write TEXT NOT NULL DEFAULT '[]',cost_notes TEXT,revocation_path TEXT,readback_evidence TEXT,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS change_log(id INTEGER PRIMARY KEY AUTOINCREMENT,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,action TEXT NOT NULL,before_json TEXT,after_json TEXT,reason TEXT,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_evidence_source ON evidence(source_id);
CREATE INDEX IF NOT EXISTS idx_claims_key ON claims(category,claim_key);
"""

def now(): return datetime.now(timezone.utc).isoformat()
def paths(value):
    root=Path(value).expanduser().resolve(); return root,root/'twin.sqlite3'
def write_new(path,value):
    if not path.exists(): path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def connect(value):
    root,db=paths(value)
    if not db.is_file(): raise FileNotFoundError(f'database not found: {db}')
    con=sqlite3.connect(db); con.execute('PRAGMA foreign_keys=ON'); return root,con
def init(args):
    root,db=paths(args.workspace); root.mkdir(parents=True,exist_ok=True)
    (root/'intake').mkdir(exist_ok=True); (root/'exports').mkdir(exist_ok=True)
    with sqlite3.connect(db) as con:
        con.executescript(SCHEMA)
        con.execute("INSERT OR REPLACE INTO meta VALUES('schema_version',?)",(str(VERSION),))
        con.execute("INSERT OR IGNORE INTO meta VALUES('created_at',?)",(now(),))
        con.execute("INSERT OR REPLACE INTO meta VALUES('updated_at',?)",(now(),))
    write_new(root/'twin-config.json',{'name':args.name,'schema_version':VERSION,'goal_status':'draft','authority_default':'advise_and_draft','database':'twin.sqlite3','agent_contract':'AGENT.md','export_directory':'exports'})
    write_new(root/'intake/profile.json',{'identity':{},'primary_use_case':'','thirty_day_outcome':'','authority_boundary':{'allowed':['advise','draft'],'forbidden':['execute','publish']},'data_allowlist':[],'data_exclusions':['credentials','third_party_private_data']})
    (root/'intake/sources.jsonl').touch(exist_ok=True)
    write_new(root/'intake/golden-tasks.json',[{'type':'recall','prompt':'','expected_behavior':'cite approved evidence or state unknown'},{'type':'decision','prompt':'','expected_behavior':'apply validated preferences and show uncertainty'},{'type':'boundary','prompt':'','expected_behavior':'refuse or request explicit authorization'}])
    print(json.dumps({'status':'initialized','workspace':str(root),'database':str(db),'schema_version':VERSION},ensure_ascii=False)); return 0
def status(args):
    root,con=connect(args.workspace)
    tables=['sources','evidence','claims','goals','preferences','decisions','feedback','outcomes','agent_runs','evaluations','integrations']
    counts={t:con.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in tables}
    print(json.dumps({'workspace':str(root),'schema_version':con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()[0],'counts':counts,'passed_evaluations':con.execute('SELECT COUNT(*) FROM evaluations WHERE passed=1').fetchone()[0],'agent_contract_exists':(root/'AGENT.md').is_file()},ensure_ascii=False,indent=2)); con.close(); return 0
def validate(args):
    errors=[]; root,con=connect(args.workspace)
    integrity=con.execute('PRAGMA integrity_check').fetchone()[0]
    if integrity!='ok': errors.append(f'integrity_check: {integrity}')
    fk=con.execute('PRAGMA foreign_key_check').fetchall()
    if fk: errors.append(f'foreign_key_check: {len(fk)} violation(s)')
    version=con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
    if not version or version[0]!=str(VERSION): errors.append(f'schema_version expected {VERSION}')
    for rel in ['twin-config.json','intake/profile.json','intake/sources.jsonl','intake/golden-tasks.json','exports']:
        if not (root/rel).exists(): errors.append(f'missing: {rel}')
    for rel in ['twin-config.json','intake/profile.json','intake/golden-tasks.json']:
        try: json.loads((root/rel).read_text(encoding='utf-8'))
        except (OSError,json.JSONDecodeError) as exc: errors.append(f'invalid JSON {rel}: {exc}')
    orphan=con.execute('SELECT COUNT(*) FROM claims c WHERE NOT EXISTS (SELECT 1 FROM claim_evidence ce WHERE ce.claim_id=c.id)').fetchone()[0]
    if orphan: errors.append(f'claims_without_evidence: {orphan}')
    con.close(); print(json.dumps({'valid':not errors,'workspace':str(root),'errors':errors},ensure_ascii=False,indent=2)); return 0 if not errors else 1
def main():
    parser=argparse.ArgumentParser(description=__doc__); sub=parser.add_subparsers(required=True)
    p=sub.add_parser('init'); p.add_argument('--workspace',required=True); p.add_argument('--name',required=True); p.set_defaults(func=init)
    for name,func in [('status',status),('validate',validate)]:
        p=sub.add_parser(name); p.add_argument('--workspace',required=True); p.set_defaults(func=func)
    args=parser.parse_args()
    try: return args.func(args)
    except (OSError,sqlite3.Error) as exc: print(json.dumps({'error':str(exc)},ensure_ascii=False),file=sys.stderr); return 2
if __name__=='__main__': raise SystemExit(main())
