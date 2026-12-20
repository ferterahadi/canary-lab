# The urge to fix one more thing

I’d put Canary Lab on hold for a while. I only started working on it again when Astra 6.3 came out.

When I checked my workspace, the last test run was on November 20.

I’d gone almost a month without using Canary Lab.

I was still shipping with Claude Code and Codex.

And I was doing fine.

What’s funny is that my first instinct was still to figure out what else I could fix.

## In April, I was the one copying logs

I was using [Claude Opus 4.6](https://www.anthropic.com/news/claude-opus-4-6). I’d give it a task, come back to a bunch of green checkmarks and still have to figure out whether the thing I’d asked for actually worked.

Claude was already pretty good at debugging. But when a Playwright test failed, I’d still go through the logs across multiple backend services, find the lines for that particular test and paste them into Claude.

At some point I wondered why I was still in the middle of all this.

That’s how Canary Lab started. It launched the services, set up the environment variables and ran the tests. It [marked the start and end of each Playwright test](https://github.com/ferterahadi/canary-lab/commit/8092ca7c0bcbcc9077de1388a47bf6a5e7196931) in each service’s logs. When a test failed, Claude could read the lines between those markers, figure out what went wrong, fix the code and run the same test again.

For a while I used it all the time.

By the time I was using [Opus 4.8](https://www.anthropic.com/news/claude-opus-4-8), I was getting more comfortable letting Claude Code investigate a failure, make a fix and rerun the test on its own.

But there was one question I still wanted answered.

## What changed between the failure and the pass?

Did the agent fix the bug? Or did it change what the test was checking?

So I made Canary Lab show me exactly which lines the agent had changed. I could compare the two versions of the test before deciding whether to accept the changes.

But to understand what those changes meant, I still had to read every line of every test the agent wrote.

I’d built Canary Lab to make development easier, and here I was with another repetitive task.

When I came back to Canary Lab, I thought I’d try something different. I’m a visual learner, so I figured I could review the tests much faster if I turned them into [flowcharts with plain English descriptions](https://x.com/fer_terahadi/status/2132717139874463974).

I’m still quite proud of how they turned out.

Then I thought, if an agent writes a million test cases, do I really have to review all of them?

Even if I could read a flowchart in a fraction of the time it took me to read the code, there’s no way I could get through a million flowcharts.

I’d been trying to figure out how to review each test faster. But if I were building a software factory, why would I design it so every test had to go through me?

## The test nobody wrote

The flowcharts made it easier for me to see what the agent had tested. I still had to figure out whether it had tested the right thing.

If I just ask the agent to “create me evals” without thinking through the evaluation criteria myself, what does a green test actually tell me?

Take a restaurant booking app, for example.

- A customer taps “Book”.
- Nothing happens, so they tap again.
- A few seconds later, there are two bookings in the database for the same customer, table and time.

The agent says it’s fixed. I open the flowchart and follow along.

- Tap “Book”.
- **Wait for confirmation**, then tap “Book” again.
- Check the database. There’s only one booking, so the test passes.

I could easily look at that and think, “Two taps, one booking. Looks good to me.”

But would that test have failed before the fix?

It might have passed then, too.

The test waits for confirmation before tapping again. In the real world, customers often tap again while they’re still waiting for the app to respond.

Even with the flowchart in front of me, I could easily have missed that.

## What I wish I’d asked in April

I’d spent months thinking about how to make reviewing tests easier.

I wish I’d spent a little more time thinking about what would make reviewing them unnecessary in the first place.

I wish I’d taken a step back before turning Canary Lab into a product and asked myself one question.

**As agents get better, what gets harder for me?**

The better agents get at debugging, the less I need a tool that helps them debug.

But the faster they build software, the harder it becomes for me to verify everything they’ve built.

The irony is, I already knew that. That was the very reason I turned Canary Lab into a verification tool.

What I didn’t realise was that I could identify the right problem and still spend months optimising a process I should’ve questioned in the first place.

Even after a month of shipping without Canary Lab, I still had the urge to fix one more thing.

## The Farewell

In April I kept copying logs and wished I had a tool to do it for me.

By December I had a tool and kept looking for reasons to use it.

So I’m ending active development of Canary Lab. The code and the published versions will stay available.

Thank you to everyone who tried Canary Lab or followed along as I built it.

I’m excited about what I’ll build next, and I’m looking forward to sharing it with you.
