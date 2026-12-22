'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {preview,insert}=require('../evidence-draft.js');
const old=require('../plan-engine.js');
const facts=Object.freeze({project:'Sensor test',action:'Built a Python calibration tool for 16 sensors',outcome:'The team verified the readings.'});
const chinese={project:'传感器测试',action:'将测试结果整理成表格',outcome:'团队复现了测试结果。'};
const project={kind:'project',line:preview(facts)};

test('browser export produces the same plain text as Node without network or storage',()=>{
  const browser=vm.createContext({URL});
  vm.runInContext(fs.readFileSync(require.resolve('../evidence-draft.js'),'utf8'),browser);
  const line=browser.HTEvidence.preview({...facts,url:'https://example.org/my-proof'});
  assert.equal(line,'Sensor test · https://example.org/my-proof\n- '+facts.action+'. '+facts.outcome);
  assert.equal(browser.HTEvidence.insert('Profile',[{kind:'project',line}]),'Profile\n\nProjects\n'+line);
});

test('default project output is backward compatible and optional styles preserve facts',()=>{
  assert.equal(project.line,old.bullet(facts));
  assert.equal(insert('Experience\nPrevious work',[project]),old.insert('Experience\nPrevious work',project.line));
  assert.equal(preview({...facts,style:'impact'}),'Sensor test\n- The team verified the readings. '+facts.action);
  assert.equal(preview({...facts,style:'plain'}),'Sensor test\n- '+facts.action+'\n- '+facts.outcome);
  assert.equal(preview({...chinese,lang:'zh'}),'传感器测试\n- 将测试结果整理成表格。团队复现了测试结果。');
  assert.equal(preview({...facts,action:' • Built a Python\n calibration tool for 16 sensors.  '}),project.line);
  assert.doesNotMatch(preview({...facts,kind:'competition'}),/winner|award|first place|%/i);
});

test('empty, speculative, unfinished and oversized entries fail without truncation',()=>{
  for(const value of [undefined,null,42,{},false])assert.equal(preview(value),'');
  for(const [field,limit] of [['project',100],['action',500],['outcome',360]]){
    for(const bad of ['','  ','TBD','TODO','Add [metric]','N/A','提升 X%','待确认','【待补充】','???','A'.repeat(limit+1)])
      assert.equal(preview({...facts,[field]:bad}),'',field+' '+bad);
  }
  for(const plan of ['I plan to enter','We will conduct interviews','Not yet completed','Work in progress','Results pending',
    '预计完成测试','计划用 Python 分析数据','尚未完成','正在制作','还没有结果']){
    assert.equal(preview({...facts,action:plan}),'',plan);
    assert.equal(preview({...facts,outcome:plan}),'',plan);
  }
  assert.equal(preview({...facts,kind:'constructor'}),'');
  assert.equal(preview({...facts,style:'inflated'}),'');
});

test('planned and unperformed work is rejected at preview and insertion, including contractions',()=>{
  const unfinished=[
    "I'm planning to build a Python tool", 'I am about to start learning Python',
    'I’m currently working on my Python submission', "We're hoping to enter the competition",
    'Built a parser. I am still preparing to publish the results.',
    'I designed a test and I plan to run it tomorrow', 'I have yet to complete the assignment',
    "I haven't completed the exercise", 'I never used Python for testing',
    '我准备在下个月参加比赛', '我从未使用过 Python', '还没有完成验证'
  ];
  for(const phrase of unfinished){
    assert.equal(preview({...facts,action:phrase}),'',phrase);
    assert.equal(preview({...facts,outcome:phrase}),'',phrase);
    const forged={kind:'work',line:'Test project\n- '+phrase+'. A draft exists.'};
    assert.equal(insert('Summary',[project,forged]),'',phrase);
  }
  for(const result of ['There was no significant change.', 'I did not find any duplicates.', '没有发现明显改善。']){
    assert.ok(preview({...facts,outcome:result}),result);
  }
  assert.ok(preview({...facts,action:'Built a planning tool using Python'}));
});

test('only complete credential-free HTTP(S) proof links may enter a CV',()=>{
  for(const url of ['https://github.com/example/project#test','http://example.org/作品?a=1&b=2']){
    const line=preview({...facts,url});
    assert.ok(line.includes(url));
    assert.ok(insert('Summary',[{kind:'open',line}]).includes(url));
  }
  for(const url of ['javascript:alert(1)','data:text/html,x','//example.org','file:///tmp/test','ftp://example.org',
    'https://user:pw@example.org','https://example.org/ a','https://example.org/%0d%0a','https://','https://example.org/\nSkills',
    'https://example.org/"x','https://example.org/'+'q'.repeat(500)]){
    assert.equal(preview({...facts,url}),'',url);
  }
});

test('exact section aliases prevent accidental insertion into a related but distinct section',()=>{
  const cases=[
    ['project','## **Selected Projects:**'],['competition','Hackathons'],['open','Open-source contributions'],
    ['volunteer','Volunteer Experience'],['portfolio','PORTFOLIO'],['research','Research Projects'],
    ['community','Community engagement'],['certificate','Licences & Certifications'],
    ['work','Professional Experience'],['skill','Technical Skills']
  ];
  const cv=cases.map(([,header])=>header+'\nOld text').join('\n\n');
  const entries=cases.map(([kind])=>({kind,line:preview({...facts,kind,project:'My '+kind})}));
  const expected=cases.map(([,header],i)=>header+'\n'+entries[i].line+'\nOld text').join('\n\n');
  assert.equal(insert(cv,entries.slice().reverse()),expected);
  assert.equal(insert('Work history\nI developed personal projects.\nResearch Projects\nOriginal',[project]),
    'Work history\nI developed personal projects.\nResearch Projects\nOriginal\n\nProjects\n'+project.line);
});

test('batch insertion keeps selection order and detects document language and line endings',()=>{
  const first={kind:'project',line:preview(chinese)};
  const second={kind:'project',line:preview({...chinese,project:'机器人调试',action:'测试并校准了机械臂'})};
  assert.equal(insert('技能\r\n测试',[first,second]),('技能\n测试\n\n项目经历\n'+first.line+'\n'+second.line).replace(/\n/g,'\r\n'));
  assert.equal(insert('Experience\nExisting role',[first]),'Experience\nExisting role\n\nProjects\n'+first.line);
  assert.equal(insert('工作经历\n原经历\n项目经历：\n原项目',[first]),'工作经历\n原经历\n项目经历：\n'+first.line+'\n原项目');
});

test('invalid, repeated and overflowing batches fail atomically',()=>{
  const impact={kind:'project',line:preview({...facts,style:'impact',url:'https://example.org/work'})};
  const plain={kind:'project',line:preview({...facts,style:'plain'})};
  const source='Profile\nOlder experience';
  const draft=insert(source,[project]);
  const other={kind:'skill',line:preview(chinese)};
  for(const duplicate of [project,impact,plain]){
    assert.equal(insert(draft,[other,duplicate]),'');
    assert.equal(insert(source,[project,duplicate]),'');
  }
  for(const invalid of [null,{}, {kind:'work',line:''},{kind:'skill',line:'Skills\n- TBD'},
    {kind:'unknown',line:project.line},{kind:'skill',line:'Example\n- Built a tool\nExperience'}]){
    assert.equal(insert(source,[project,invalid]),'');
  }
  assert.equal(insert(source,[]),'');
  assert.equal(insert('',[other]),'');
  const padded=source.padStart(20000-draft.length+source.length,'a');
  assert.equal(insert(padded,[project]).length,20000);
  assert.equal(insert(padded,[project,other]),'');
});
