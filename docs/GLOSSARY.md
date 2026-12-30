# AI glossary

Plain-language definitions for the terms every app's AI settings screen
throws at a new user.

**Want the interactive version?** [`docs/ai-glossary.html`](./ai-glossary.html)
covers the same terms in English, French, and Hebrew, with a real-world
analogy per term, a Gemini/GPT/Claude comparison, and a live dispatch
simulator — open it directly, or via
[jsDelivr](https://cdn.jsdelivr.net/gh/joka-7/ModelDispatcher@main/docs/ai-glossary.html)
for a rendered page instead of raw source. `ModelPicker`'s "New to AI
agents?" link points there by default; this file is the plain-text fallback
for anywhere HTML doesn't render.

## Model

The actual AI system that turns your text into a reply — Google's Gemini,
OpenAI's GPT, Anthropic's Claude, and so on. Different models cost different
amounts, answer at different speeds, and are better or worse at different
kinds of tasks. "Which model?" just means "which AI, specifically" — most
providers offer several, usually trading cost against capability.

## Provider

The company that runs a model and answers requests for it — Google,
OpenAI, Anthropic, Groq. "Provider" is the company/service; "model" is the
specific AI it's running for you.

## Prompt

The text you send the model — your question or instruction. Everything the
model produces is a response to some prompt, whether you typed it directly
or an app built it for you behind the scenes.

## Agent

A program that uses a model in a loop: it can look at the model's reply,
decide to take an action (like calling a tool or searching for something),
feed the result back in, and repeat — instead of a single one-shot
question and answer. "AI agent" just means "AI with the ability to act
and iterate," not a fundamentally different technology from the model
underneath it. Chat apps now come with agents too, so the same product can
answer a question or go and do the work: Codex and Claude Code change a
project's code, and Claude Cowork works on the files on your computer.

## Personal agent

An agent that keeps working when you're not there: it connects to your
email, calendar and other apps, runs on a computer in the cloud, and comes
back to you when something is done or needs you. Tasks in Gemini, Claude
Duet, ChatGPT's dots and Grok Bot all work this way. Decide what you connect
it to, and what it has to ask you about first. (Grok, from xAI, is unrelated
to Groq, the provider in the picker.)

## API key

A password-like string that proves to a provider that requests are coming
from you, and lets them bill (or rate-limit) your usage specifically. You
get one from the provider's own website — see the "Open the site and
create a key" link in the picker, for the provider you choose there — and it goes in the app's settings, not shared
with anyone else. You can also do without one: save a favorite free AI chat
in `ModelPicker`, and the app's `AskExternallyButton` hands your question to
that public chat website instead of calling an API.

## BYOK (bring your own key)

The pattern this project's browser-based apps use: instead of the app
paying for and managing API keys on your behalf, you supply your own key for
whichever provider you want to use. In most of these apps the key is kept
only on your own device. An app that keeps it on its server says so in its
AI settings.
