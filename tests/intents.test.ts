import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractName, parseAnswer, parseCommand } from '../src/voice/intents.ts'

test('commands are understood in every language, English words included', () => {
  const cases: [string, Parameters<typeof parseCommand>[1], string | null][] = [
    ['start', 'en', 'start'],
    ['Start the session please', 'en', 'session'],
    ['how am I doing', 'en', 'status'],
    ['switch to Hindi', 'en', 'lang:hi'],
    ['voice off', 'en', 'mute'],
    ['शुरू करो', 'hi', 'start'],
    ['मैं कैसा कर रहा हूँ', 'hi', 'status'],
    ['आवाज़ बंद करो', 'hi', 'mute'],
    ['तमिल', 'hi', 'lang:ta'],
    ['next', 'hi', 'next'],
    ['শুরু করো', 'bn', 'start'],
    ['அடுத்து', 'ta', 'next'],
    ['మళ్లీ చెప్పు', 'te', 'repeat'],
    ['थांबा', 'mr', 'stop'],
    ['I know what to do', 'en', null],
  ]
  for (const [text, lang, want] of cases) assert.equal(parseCommand(text, lang).best, want, `${lang}: ${text}`)
})

test('answers to the setup questions', () => {
  assert.equal(parseAnswer('my right hand', 'en', 'hand'), 'right')
  assert.equal(parseAnswer("I don't know", 'en', 'stroke'), 'unknown')
  assert.equal(parseAnswer('it was a bleed', 'en', 'stroke'), 'hemorrhagic')
  assert.equal(parseAnswer('दायाँ हाथ', 'hi', 'hand'), 'right')
  assert.equal(parseAnswer('पता नहीं', 'hi', 'stroke'), 'unknown')
  assert.equal(parseAnswer('बहुत कमज़ोर है', 'hi', 'severity'), 'severe')
  assert.equal(parseAnswer('नहीं', 'hi', 'yesno'), 'no')
  assert.equal(parseAnswer('ডান হাত', 'bn', 'hand'), 'right')
  assert.equal(parseAnswer('இடது கை', 'ta', 'hand'), 'left')
  assert.equal(parseAnswer('తీవ్రం', 'te', 'severity'), 'severe')
  assert.equal(parseAnswer('हो', 'mr', 'yesno'), 'yes')
})

test('short words only match whole words', () => {
  assert.equal(parseAnswer('I know', 'en', 'yesno'), null)
  assert.equal(parseAnswer('no', 'en', 'yesno'), 'no')
})

test('names are pulled out of a sentence', () => {
  assert.equal(extractName('My name is Asha'), 'Asha')
  assert.equal(extractName('मेरा नाम राम है'), 'राम')
  assert.equal(extractName('I am ravi kumar'), 'Ravi Kumar')
  assert.equal(extractName('என் பெயர் லதா'), 'லதா')
})
