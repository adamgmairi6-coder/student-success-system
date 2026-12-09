import test from 'node:test';import assert from 'node:assert/strict';import {averageGrade,requiredScore} from '../src/grades.js';
test('weighted grade average',()=>assert.equal(averageGrade([{score:80,weight:2},{score:100,weight:1}]),260/3));
test('required final score',()=>assert.equal(requiredScore([{score:80,weight:60}],85,40),92.5));
test('empty average',()=>assert.equal(averageGrade([]),null));
