// Run from the project root with node --test tests/planner.test.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');

// Load the same browser script as index.html in this isolated test process.
globalThis.window = {};
require('../milestone-model.js');
const {preparePlan, progress} = window.LQMilestoneModel;

test('an empty year and its twelve months do not create work', () => {
  const periods = Array.from({length:13}, () => preparePlan({}));
  assert.deepEqual(progress(periods), {done:0, total:0, achieved:0});
  periods[1].done = true;
  assert.deepEqual(progress(periods), {done:0, total:0, achieved:1});
});

test('normalizing old tasks and milestones preserves photo IDs across saves', () => {
  const day = preparePlan({
    notes:'Original notes',
    tasks:['Read', {text:'Write', done:true}],
    milestones:[{
      id:'old-goal', title:'Play guitar', description:'Two songs',
      done:true, hasImage:true
    }]
  });
  const reloaded = preparePlan(JSON.parse(JSON.stringify(day)));
  assert.deepEqual(reloaded, day);
  assert.equal(reloaded.notes, 'Original notes');
  assert.equal(reloaded.tasks.length, 3);
  assert.equal(new Set(reloaded.tasks.map(task => task.id)).size, 3);
  assert.deepEqual(reloaded.tasks[2], {
    id:'old-goal', text:'Play guitar', description:'Two songs',
    done:true, hasImage:true, priority:'medium'
  });
  assert.deepEqual(progress([reloaded]), {done:2, total:3, achieved:0});
});

test('quest priorities default to medium and sort stably without reordering saved tasks', () => {
  const {byPriority} = window.LQMilestoneModel;
  const day = preparePlan({tasks:[
    {text:'Later', priority:'low'}, 'Read', {text:'Due', priority:'high'},
    {text:'Write', priority:'unknown'}, {text:'Call', priority:'high'}
  ]});
  const reloaded = preparePlan(JSON.parse(JSON.stringify(day)));
  assert.deepEqual(reloaded, day);
  assert.deepEqual(byPriority(reloaded.tasks).map(task => task.text),
    ['Due', 'Call', 'Read', 'Write', 'Later']);
  assert.deepEqual(reloaded.tasks.map(task => task.priority),
    ['low', 'medium', 'high', 'medium', 'high']);
});

test('completing a period never counts a quest twice', () => {
  const year = preparePlan({tasks:['Learn guitar']});
  const month = preparePlan({tasks:[{text:'Choose a song', done:true}]});
  const week = preparePlan({done:true});
  const day = preparePlan({done:true, tasks:[{text:'Practice', done:true}]});
  const plans = [year, month, week, day];
  assert.deepEqual(progress(plans), {done:2, total:3, achieved:2});
  day.tasks[0].done = false;
  assert.deepEqual(progress(plans), {done:1, total:3, achieved:2});
  year.tasks.pop();
  assert.deepEqual(progress(plans), {done:1, total:2, achieved:2});
});
