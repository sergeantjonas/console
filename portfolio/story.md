## Why

I have more than one server. To see how they were doing, I had to go through several tabs and command
lines. I wanted one place with a good overview of all of them, that also tells me when anything is wrong.

## What was hard

Knowing what to show, and in what way. There is a lot that a server can tell, and a page with all of it
is too much to take in. So what needs me is at the top, and the graphs come after it.

![A whole day: one disk that fills up, then the servers, the projects, the sites and the backups](day-1440.webp)

There is a second view, for when I want to know what else happened at the same time. It puts all of it
on one line of time: the servers, the deploys, every job that ran and every site that was down.

![The same day on one line of time, with a dot for each time that a job ran and a cross for the one that failed](timeline-1440.webp)

## The part without a page

Console only shows things. Finding out what is wrong is the work of pulse, a service of its own. Servers,
deploys and backups tell pulse how it went, and when they will report again. When something fails or
stays silent, pulse sends me a message.

They are apart for two reasons. Pulse has to go on when Console is down. And everything that reports has
to get in at pulse, while Console is only for me.

## What is still missing

Control. Right now it shows me things, and I cannot act on any of them there.
