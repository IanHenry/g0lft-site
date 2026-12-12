"""Writes the ten signal pages, so that all of them keep the same shape. Run it, then quarto render.

Order is the order on signals.qmd, highest frequency first, and each page links to the next one down.
"more" links to what is already on the site: a project first, then posts.
Second version, 12 December 2026, after a fact check and a read through by somebody new to it.
"""
import os
IQ = "../../thinking-posts/2025-12-19-sdr_theory/2025-12-19-sdr_theory.qmd"
DONGLE = "a USB receiver, often called a dongle. It plugs into a computer and costs far less than a radio"
P = [
dict(slug="aircraft-adsb", search="What ADS-B aircraft signals look like on a waterfall", title="Aircraft: ADS-B", freq="1090 MHz", hook="Track aircraft", silent=1,
 desc="What the signals behind every flight tracking website look like, on a waterfall and an I/Q plot.",
 how="Recorded at my station, slowed down 20 times, silent", alt="Waterfall and I/Q plot of aircraft messages on 1090 MHz, ten seconds",
 facts="Each message lasts about a tenth of a millisecond. The signal is switched on and off.",
 see="Each thin line on the waterfall is one message from a plane. On the I/Q plot the dot is either in the middle or out at the end, because the signal is either off or on.",
 what="ADS-B is how flight tracking websites know where the planes are. Airliners send their position about twice a second, and their speed and other details in between, all on this one frequency. The messages sometimes collide. It switches on and off like Morse, a million times a second, but each bit is one pulse, and what matters is whether it comes early or late.",
 first="Open a [live aircraft map](https://globe.adsbexchange.com/), find a plane you can see or hear, and read its height and speed. That came from signals like these.",
 hard="Nothing for the map. To receive it yourself, "+DONGLE+". The antenna only needs to be about 7 cm long.", soft="[readsb](https://github.com/wiedehopf/readsb) with the [tar1090](https://github.com/wiedehopf/tar1090) map, free, on a Raspberry Pi. Its author has a [step by step guide](https://github.com/wiedehopf/adsb-scripts/wiki/Automatic-installation-for-readsb).",
 sim=("6a", "Open Morse in Signal Explorer", "It's switched on and off too, slow enough to watch."), more=["../../projects/raspberry-pi-sdr.qmd|Raspberry Pi SDR|the small receiver I built that draws this", "../../talks.qmd|My talks|the I/Q talk includes this recording"]),
dict(slug="meshcore-lora", search="What a LoRa signal looks like on a waterfall: MeshCore", title="MeshCore and LoRa", freq="869.618 MHz", hook="Send texts without a phone network", silent=1,
 desc="What a LoRa message from my own MeshCore node looks like, and how to join in.",
 how="My own node, slowed down 50 times, silent", alt="Waterfall and I/Q plot of a LoRa message from a MeshCore node, ten seconds",
 facts="62.5 kHz wide. Each sweep takes about four thousandths of a second.",
 see="Sloping lines that cross the waterfall from left to right, then start again at the left. Two slope the other way, and they mark the end of the opening pattern. On the I/Q plot it's a ring, because the strength never changes.",
 what="LoRa is a way of sending small messages a long way on very little power. It sends each piece as a sweep in frequency, called a chirp. A receiver that knows the shape of the sweep can find it when it's weaker than the noise. MeshCore uses it to pass text messages from node to node. It isn't amateur radio. It uses a band that needs no licence, so anybody can join in, as long as they keep to the limits on power and time on the air.",
 first="Open the [MeshCore map](https://map.meshcore.io/) and see whether anybody near you has a node.",
 hard="A small LoRa board for the 868 MHz band, such as a Heltec or a RAK.", soft="[MeshCore](https://github.com/meshcore-dev/MeshCore), which is free and open source. Set the board up as a companion, which is a node that your phone connects to.",
 sim=None, more=["../satellites-tinygs/index.qmd|Satellites on TinyGS|the same kind of signal from orbit", "../../station.qmd|My station|where the node lives"]),
dict(slug="satellites-tinygs", search="Hearing satellites with TinyGS: what the signals look like", title="Satellites on TinyGS", freq="400 to 438 MHz", hook="Hear satellites", silent=1,
 desc="The two kinds of signal my small ground station hears from satellites, and how to set one up.",
 how="Modelled, slowed down 32 times, silent", alt="Waterfall and I/Q plot of two modelled satellite packets, LoRa and then FSK, ten seconds",
 facts="LoRa here is 125 kHz wide. FSK is a narrow band that switches between two frequencies.",
 see="First LoRa, as rows of sloping lines. Then a narrow band of FSK, which switches between two frequencies, one for a nought and one for a one.",
 pic=("board.jpg", "My board. The ring on the map is the satellite it's following.", "A small white circuit board whose screen shows a map of the world with a ring marking a satellite"),
 what="TinyGS is a network of small home ground stations. Its server tells mine which satellite to listen for. Mine has logged over a thousand packets since October 2026, and nearly all the LoRa ones were weaker than the noise. That's why this clip is modelled: a real recording would look empty.",
 first="Open the [live map](https://app.tinygs.com/) and see which satellites are being heard now.",
 hard="A LoRa board for 433 MHz. The antenna in the box often hears very little, so plan for a better one.", soft="[TinyGS](https://tinygs.com/), which is free. You need an invitation or a Telegram account [to join](https://tinygs.com/tutorials/how_to_join_tinygs/). The board can transmit, so leave that switched off.",
 sim=None, more=["../meshcore-lora/index.qmd|MeshCore and LoRa|the same signal in a real recording", "../../station.qmd|My station|the ground station and what feeds from it"]),
dict(slug="digital-voice", search="What digital voice looks and sounds like: Fusion, DMR and D-STAR", title="Digital voice", freq="70 cm band", hook="Talk on the digital voice networks",
 desc="What the harsh buzz on 70 cm is, measured from my own hotspot.",
 how="My own hotspot, recorded off the air, with sound", alt="Waterfall and I/Q plot of a digital voice signal, nine seconds",
 facts="12.5 kHz channel. Four frequencies, 900 and 2,700 Hz either side of the middle, with a new one chosen 4,800 times a second.",
 see="A solid band that looks the same through speech and pauses for as long as the hotspot is sending, and a ring on the I/Q plot.",
 what="The radio turns your voice into numbers and sends those. This is Yaesu's version, called Fusion. The dot turns at one of four speeds, and each speed stands for two bits. I measured mine and it matches Yaesu's document. The noise you hear is what an ordinary FM radio makes of it.",
 first="Look up your nearest digital repeater on [ukrepeater.net](https://ukrepeater.net/repeaterlist.html) and listen to it on an ordinary FM handheld. If you hear the buzz in this clip, you're in range.",
 hard="A digital radio for the system your local repeater uses. A hotspot helps if there's no repeater in range. It's a small gateway on your desk that joins the radio to the internet. You need an amateur licence to transmit.", soft="[WPSD Classic](https://w0chp.radio/wpsd-project/) if you build a hotspot. It's free.",
 sim=("5b", "Open an FM repeater in Signal Explorer", "The ring is the same. What differs is how it turns."), more=["../../projects/mmdvm-hotspot.qmd|MMDVM Digital Voice Hotspot|how I built this one", "../../projects/radio-memory-builder.qmd|Radio Memory Builder|for getting the repeaters into a Yaesu"]),
dict(slug="fm-repeater", search="What an FM repeater looks like on a waterfall and an I/Q plot", title="An FM repeater", freq="145.750 MHz", hook="See somebody talking",
 desc="GB3PI on a waterfall and an I/Q plot at the same moment, and why one is a line and the other a ring.",
 how="GB3PI, recorded at my station, with sound", alt="Waterfall and I/Q plot of the FM repeater GB3PI, ten seconds",
 facts="12.5 kHz channel. This voice swings the frequency about 2 kHz each way.",
 see="A thin line that spreads when somebody talks, and a ring that never changes size. The line and the ring are the same signal, drawn two ways.",
 what="A repeater is a station on high ground that sends out again what it hears, so a handheld can reach much further. FM sends the voice by moving the frequency, too fast to follow by eye, so the line looks wider. The strength stays the same, so the dot keeps its distance from the middle and turns one way, then the other.",
 first="Open [Hack Green](http://hackgreensdr.org:8902/) and look for a repeater near Cheshire. Watch the line when somebody speaks. To hear one near you, find it on [ukrepeater.net](https://ukrepeater.net/repeaterlist.html) and use your handheld.",
 hard="Your handheld, if you have one, to hear it while you watch. If not, a web browser is enough. Later, "+DONGLE+".", soft="A web browser. Hack Green is a shared receiver in Cheshire with 2 m and 70 cm. If there's no sound, allow audio for the page.",
 sim=("5b", "Open an FM repeater in Signal Explorer", "Scroll down to the plots. The noise slider is under The channel. Turn it up until the ring breaks, then tune it slightly wrong."), more=["../../thinking-posts/2026-01-06-exploring-repeater-iq/2026-01-06-exploring-repeater-iq.qmd|Seeing an FM repeater in IQ space|this recording taken apart", IQ+"|What your SDR sees: I and Q in pictures|the theory behind the ring"]),
dict(slug="packet", search="What packet radio looks and sounds like", title="Packet radio", freq="144.950 MHz", hook="Leave a message on a radio mailbox",
 desc="What packets from my node GB7CAM look and sound like, and how to connect to it.",
 how="Modelled on GB7CAM, with sound", alt="Waterfall and I/Q plot of modelled packet radio bursts, eight seconds",
 facts="1,200 bits a second, as two tones of 1,200 and 2,200 Hz inside an FM signal.",
 see="Short blocks with silence between them. Each one starts with a steady pattern, which lets the receiver lock on, and then the data.",
 what="Switching between the two tones carries the message. Every packet says who it's from and who it's for, and ends with a check so the far end can spot errors. When two stations are connected, a damaged packet is sent again. GB7CAM, the node I run, started with a £20 Raspberry Pi and a £10 handheld. I modelled this clip because the node is so close that it overloads my receiver. It reads back correctly in a decoder.",
 first="Open the [GB7CAM network graph](https://gb7cam.org.uk/graph.html) and see which nodes are linked. If you're near Cambridge, listen on 144.950 MHz.",
 hard="An FM radio for 2 m, and a data cable for it.", soft="[Dire Wolf](https://github.com/wb2osz/direwolf), which is free. It does the job of a TNC, the box that turns packets into sound and back. Then see [how to connect to GB7CAM](https://gb7cam.org.uk/services.html). You need an amateur licence to connect, but anyone can listen.",
 sim=None, more=["../../projects/gb7cam.qmd|GB7CAM Packet Node|the node I run", "../../blog-posts/2026-07-24-why-i-built-gb7cam/2026-07-24-why-i-built-gb7cam.qmd|Why I Built GB7CAM|how it went from £30 of parts to a working node", "../../thinking-posts/2026-09-06-four-networks-one-prefix/2026-09-06-four-networks-one-prefix.qmd|Four networks, one prefix|where packets go after the first node"]),
dict(slug="aprs", search="What APRS looks and sounds like on 144.800 MHz", title="APRS", freq="144.800 MHz", hook="See who is nearby",
 desc="The short harsh bursts on 144.800 MHz, and how to read them.",
 how="Recorded at my station, with sound", alt="Waterfall and I/Q plot of APRS bursts on 144.800 MHz, thirteen seconds",
 facts="The same two tones as packet radio. Each burst is about a second long.",
 see="Single short bursts, and a ring while each one lasts. It's quiet in between, so wait for the next one.",
 what="APRS stands for Automatic Packet Reporting System. It's packet radio used for positions and short messages. The first burst here is a digipeater in Chelmsford saying where it is. A digipeater is a station that repeats other people's packets. If you've heard a rough noise on this frequency and wondered what it was, this is it.",
 first="Find your own town on [aprs.fi](https://aprs.fi), then listen on 144.800 MHz.",
 hard="The handheld you have and an audio lead, or "+DONGLE+".", soft="[Dire Wolf](https://github.com/wb2osz/direwolf), which is free.",
 sim=None, more=["../packet/index.qmd|Packet radio|the same signal, used for mail and chat", "../../blog-posts/2026-07-24-why-i-built-gb7cam/2026-07-24-why-i-built-gb7cam.qmd|Why I Built GB7CAM|APRS was how I got into data over radio"]),
dict(slug="broadcast-fm", search="What broadcast FM and RDS look like on a waterfall", title="Broadcast FM", freq="96.0 MHz", hook="Find hidden data", silent=1,
 desc="An ordinary radio station, with its name tucked inside the signal.",
 how="BBC Radio Cambridgeshire, recorded at my station, silent because it's a broadcast", alt="Waterfall and I/Q plot of a broadcast FM station, nine seconds",
 facts="The frequency swings up to 75 kHz each way, which is fifteen times or more the width of a repeater.",
 see="A wide band that breathes with the sound, and the same ring as [a repeater](../fm-repeater/index.qmd).",
 what="It's the same kind of signal as an amateur repeater, but far wider. The extra room gives better sound, and leaves space for stereo and a quiet stream of data called RDS. That's where the station's name is hidden.",
 first="Watch the display on a car or kitchen radio tuned to FM. The station name that appears is the hidden data.",
 hard="Any FM radio with a display. To see the signal itself, "+DONGLE+".", soft="[SDR++](https://www.sdrpp.org/), free for Windows, Mac and Linux. Tune to a station in wide FM, then to a repeater, and compare how much room each takes.",
 sim=("5a", "Open broadcast FM in Signal Explorer", "Compare it with the repeater panel."), more=["../../thinking-posts/2026-01-05-exploring-fm-iq/2026-01-05-exploring-fm-iq.qmd|Seeing Broadcast FM in IQ Space|this recording taken apart"]),
dict(slug="ft8", search="What FT8 looks like on a waterfall", title="FT8", freq="14.074 MHz", hook="Copy signals too weak to hear",
 desc="Dozens of FT8 stations at once on 20 metres, all keeping time.",
 how="Recorded at my station, with sound", alt="Waterfall and I/Q plot of many FT8 stations on 14.074 MHz, sixteen seconds",
 facts="Each station is about 50 Hz wide and sends for 12.6 seconds in a 15 second turn.",
 see="Dozens of thin wavering lines that all stop and start together. Look for the gap, which is everybody changing over. On the I/Q plot it's a cloud, because it's everybody at once.",
 what="Each line is one station stepping between eight tones. They stay in step by the clock, and each is so narrow that dozens fit in the room of one voice. Each message carries extra bits, so the computer can repair what the noise spoils. That's how it [reads stations you can't hear](../../errors/index.html).",
 first="Open the [Hack Green HF receiver](http://hackgreensdr.org:8901/) at 14.074 MHz on upper sideband and watch for the gaps.",
 hard="None to watch. To decode, a radio or receiver with SSB.", soft="[WSJT-X](https://wsjtx.github.io/wsjtx/index.html), free, when you want to read the messages. Set your computer's clock accurately first, or nothing decodes.",
 sim=("6c", "Open FT8 in Signal Explorer", "The signals have the right shape and timing, but they carry random data and not messages."), more=["../../blog-posts/2026-04-25-ft8_dna_radcom.qmd|My FT8 article|what it has in common with DNA sequencing", "../../projects/ai-signal-classifier.qmd|AI Signal Classifier|teaching a machine to name signals like this"]),
dict(slug="morse", search="Reading Morse by eye on a waterfall", title="Morse", freq="14.019 MHz", hook="Read Morse by eye",
 desc="Three Morse stations in a contest, side by side, with every dot and dash in view.",
 how="Three stations in a contest, recorded at my station, with sound", alt="Waterfall and I/Q plot of three Morse stations, ten seconds",
 facts="One frequency for each station, switched on and off.",
 see="Dots and dashes you can read by eye. The newest is at the top, so read upwards. The I/Q plot follows the strongest station. The dot is out at the end while the key is down and in the middle when it's up.",
 what="It's the simplest signal there is, a carrier switched on and off. On a waterfall you can watch several conversations at once, which no ear can do.",
 first="Open the [Hack Green HF receiver](http://hackgreensdr.org:8901/) between 14.000 and 14.070 MHz and look for CQ, which means calling anyone: dash dot dash dot, then dash dash dot dash.",
 hard="None to start with.", soft="A web browser.",
 sim=("6a", "Open Morse in Signal Explorer", "Turn the noise up and see how long you can still read it."), more=[IQ+"|What your SDR sees: I and Q in pictures|where Morse is one of the first four pictures"]),
]

for n, p in enumerate(P):
    os.makedirs("signals/"+p["slug"], exist_ok=True)
    sim = "" if not p["sim"] else "\n## Change it and see\n\n[%s](../../apps/signal-explorer/index.qmd#%s). %s\n" % (p["sim"][1], p["sim"][0], p["sim"][2])
    links = "\n".join("- [%s](%s), %s" % (m.split("|")[1], m.split("|")[0], m.split("|")[2]) for m in p["more"])
    nxt = P[n+1] if n+1 < len(P) else None
    down = f'- Next down the dial: [{nxt["title"]}](../{nxt["slug"]}/index.qmd), {nxt["freq"]}' if nxt else f'- Back to the top of the dial: [{P[0]["title"]}](../{P[0]["slug"]}/index.qmd), {P[0]["freq"]}'
    iq = "" if any(IQ in m for m in p["more"]) else "\n- [%s](%s), if the ring and the dot are new to you" % ("What your SDR sees: I and Q in pictures", IQ)
    pic = "" if not p.get("pic") else "\n![%s](%s){fig-alt=\"%s\"}\n" % (p["pic"][1], p["pic"][0], p["pic"][2])
    loop = " loop" if p.get("silent") else ""
    open("signals/%s/index.qmd" % p["slug"], "w", encoding="utf8", newline="\n").write(f'''---
title: "{p["title"]}"
pagetitle: "{p["search"]}"
description: "{p["desc"]}"
image: clip.jpg
resources:
  - clip.jpg
---

# {p["title"]}

[{p["freq"]} · {p["hook"]}]{{.eyebrow}}

```{{=html}}
<figure class="sig-clip">
<video controls{loop} preload="none" playsinline poster="clip.jpg" width="1280" height="624" aria-label="{p["alt"]}"><source src="clip.mp4" type="video/mp4"></video>
<figcaption>{p["how"]}. On the left is the waterfall: brighter is stronger, and the newest is at the top. On the right is the I/Q plot of the same moment: how far out the dot is shows the strength, and how fast it turns shows how far it is from where I tuned.</figcaption>
</figure>
```

## What you see

{p["see"]}

[{p["facts"]}]{{.signal-note}}

## What it is

{p["what"]}
{pic}
## Try it yourself

::: {{.tool-grid .sig-cards}}
::: {{.tool}}
### Start here

{p["first"]}
:::

::: {{.tool}}
### Hardware

{p["hard"][0].upper()+p["hard"][1:]}
:::

::: {{.tool}}
### Software

{p["soft"]}
:::
:::
{sim}
## More on this site

{links}{iq}
{down}
- [All ten signals](../../signals.qmd)
''')
print(len(P), "pages")
