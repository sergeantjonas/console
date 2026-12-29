# The look of console

It has the look of the platform's own pages, which it shares with sign-in and the gate.
The full brief is
[`packages/ui/looks/platform.md`](https://github.com/sergeantjonas/platform/blob/main/packages/ui/looks/platform.md)
in the platform repo.

1. **For whom is it, and where do they use it?** The owner, on a phone or a laptop, to
   see in a second whether something needs them.
2. **Which three words describe the feeling?** Calm, exact, familiar.
3. **What is the only thing that may stand out?** What is late or broken. On a good day
   that is nothing, and the sentence at the top says so.
4. **Dense or airy?** Dense: on a good day the graphs of both servers fit on one screen of
   a laptop.
5. **Which fonts, and for what?** Hanken Grotesk for text, and JetBrains Mono for
   figures, such as times, sizes and commits.
6. **What should it not look like?** A control room: no dials, no graph without a
   question, and no colour that means nothing.

Each state has a shape beside its word: a filled circle for fine, a triangle for late, a
cross for broken, and an open grey circle for unknown. Unknown never looks like fine.

Every graph answers one question, and its height is the real limit, so a quiet server looks
quiet. A grey field is a time that nobody measured. The two colours of the lines mean
nothing by themselves: with two lines, the words below the graph say which is which. A
deploy is a mark with a point, and an outage a full bar.
