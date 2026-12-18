---
title: "Eighteen years of the Overlook Circle Feedercam"
pubDate: 2026-12-17
description: How my backyard bird feeder webcam went from a still image every 30 seconds in 2008 to a 24/7 YouTube live stream with a weather overlay, and what each camera taught me along the way.
draft: true
---

I've had a webcam pointed at my bird feeders in Bloomington, MN since 2008. It's run on three different cameras, two different weather data setups, and more shell scripts than I want to count. Right now it's a 24/7 [live stream on YouTube](https://www.youtube.com/live/e-TtMBt37oA), with live weather from my backyard weather station along the bottom of the picture. This is the story of how it got there.

## Why a feedercam

I've run a Davis Vantage Pro2 weather station at home since 2007, so I already had one piece of backyard hardware online. A camera on the feeders seemed like the obvious next step. I'd been watching a few other webcams that inspired it: [Pat's Backyard Bird Cam](http://www.backyardbirdcam.com/), the Coles Pond Weathercam, and the University of South Carolina Roach Camera. Yes, a camera on cockroaches.

The hard requirement was the cold. Most consumer electronics aren't rated below freezing, and it gets down to -20F or colder here in the winter. So whatever I bought had to live outside all year without a heater.

## 2008: a still image every 30 seconds

The first camera was a [StarDot NetCam](https://www.stardot.com/netcam) in StarDot's heavy duty weatherproof enclosure. Max resolution was 640x480, with a 5-50mm varifocal lens, which gave me a lot of flexibility in where to put it. I bought the pole mount and then wound up mounting it on a 4x4 post anyway. My plan was an outdoor wireless bridge to get it on my network, but "for the time being" the ethernet cable ran straight to my router inside. That's how temporary fixes go.

This wasn't video. The camera uploaded a JPEG to my website every 30 seconds (later every 10) during daylight hours. In the winter here that's only 7:30am to 4:30pm, and in the summer it stretches from 5:30am to 9:30pm. The page had a little JavaScript countdown that reloaded the image, with a cache-busting timestamp on the URL so the browser actually fetched the new one:

```js
var camImg = "img/netcam.jpg" + "?" + now.getTime();
document.images['campicture'].src = camImg;
```

Later versions of the page added the last 10 images from the previous 5 minutes, so you could scroll back if you missed something, and a gallery of birds captured on the webcam. There was no chat, so if you saw something good, the instructions were to right click, save the image, and email it to me. I was particularly hoping someone would catch an indigo bunting.

## The feeder station

I get a lot of questions about the setup, so here it is. I assembled the station myself on a 4x4 cedar post, about 7'6" tall, bolted into a ground spike that goes 3' into the ground. The spike means I can move the whole thing if I have to. The top feeder needs a stepladder, so occasionally you'll see me out there on the ladder.

Starting from the top:

- A Woodlink copper top gazebo feeder mounted directly on the post. It holds 10 lbs of seed and draws cardinals, nuthatches, rose-breasted grosbeaks, blackbirds, and blue jays. There's a bur oak right next to the feeders, and I've tried various domes on top to keep squirrels from jumping down onto it. They're about 90% effective.
- Suet logs with no-melt peanut butter suet plugs. These are fairly expensive, but I've tried other brands and my woodpeckers turn their beaks up at anything else. I get six woodpecker species, from downy to pileated. I hang the logs vertically or horizontally depending on who's showing up. When starlings or house sparrows move in, they go horizontal so the only access is from below.
- A shelled peanut feeder for the nuthatches and chickadees (and the woodpeckers, when the suet runs out).
- A thistle feeder for goldfinches, and pine siskins when they're around.
- A seed tray about 5 feet off the ground for mourning doves and cardinals.

Below the tray is a squirrel baffle, and below that is 5" sheet metal ducting from the plumbing aisle at Home Depot, all the way to the ground. The multiple feeder station idea came from the feeders on Blue Spruce Road in Sax-Zim Bog. The layout changes with the seasons: more suet in winter, oriole feeders during migration. The yard is also a National Wildlife Federation Certified Wildlife Habitat, with nest boxes, a bird bath, and native plantings. In 2008 I had a camera inside the chickadee nest box too, and those videos went up on YouTube.

## Weather on the picture

From the start I wanted the current weather on the camera image. Back then the Davis console fed a Davis Envoy, connected to a Windows XP machine running Virtual Weather Station, which uploaded to Weather Underground.

Getting that data onto the image is where it got fun. The NetCam ran an embedded uCLinux, and you could telnet right into it. So I wrote shell scripts that ran as cron jobs on the camera itself. One pulled a weather file over TFTP from a machine on my network. Another parsed it with awk and used sed to fill in placeholders in the camera's overlay config:

```sh
tempval=`/bin/awk -F'::' '/TEMP/ { print substr($2, 0) }' /etc/config/weather.txt`
...
/bin/sed -e "s/TEMP/$tempval/" -e "s/HUM/$humval/" -e "s/BAROM/$barval/" \
  -e "s/WSPD/$wspdval/" -e "s/WDIR/$wdirval/" -e "s/WCHI/$wchival/" \
  /etc/config/overlay.txt > /etc/config/replaced.txt
/bin/mv /etc/config/replaced.txt /etc/config/overlay0.conf
```

The camera picked up the new config and the overlay read something like `Temp: 27.3°F | Humidity: 83% | Barom: 28.94in | Wind: 0.0mph SE | Windchill: 27.3°F`. An older version of the script still has two commented-out attempts at computing wind chill in awk, on the camera. The later version just reads wind chill out of the weather file. For a while the scripts pulled from an AmbientWeather WeatherHub2 IP server instead.

## 2013: trying to make it live video

By 2013 I wanted real live video. I thought my camera supported h.264 encoding, which is what most streaming services require. It turns out the NetCam SC only supports MJPEG. I spent a while looking for a way to transcode MJPEG to h.264 and wasn't very successful at it.

The camera also had a BNC video out, so I bought an Axis M7001 video encoder, a small dedicated box that takes analog video in and puts h.264 out. That fed [click2stream.com](https://click2stream.com). It seemed like a pretty bare-bones service, but the plans were reasonable and it worked. The video quality wasn't quite as good as I wanted, but it was good enough at the time.

My conclusion then: if I had it to do over again, I'd go with an Axis camera, since several of their models have h.264 out of the box. But I'd already invested a lot in the NetCam, so I figured it'd keep running for several years. It did.

## Night vision (attempt one)

That same winter I tried an infrared illuminator, so the camera could keep going after dark. I bought a 130 LED illuminator because it was rated to -22F. Most of the less expensive ones didn't rate below zero, or only to -4F. It also had an IP66 rating, which means it should be fine in any weather.

For the trial run I bungeed it to the top of the camera housing. It worked, in that the camera switched to IR and there was plenty of light. But the image was extremely blurry. My guess was that it was too close, with too much light for the short distance to the feeders. Bungee cords are a fine permanent solution for temporary testing.

## YouTube live on an Axis camera

When YouTube live streaming became an option, I finally took my own advice and switched to an Axis camera, a P1365-E, around 2017. I installed the [CamStreamer](https://camstreamer.com/camstreamer-about) app on the camera, which pushes the stream straight to YouTube without a dedicated streaming PC. The site went from refreshing a still image to a live stream that's always up.

The catch was the weather overlay. Axis cameras don't give you a shell, only their API. So the scripts moved off the camera onto a Zotac ZBOX mini PC running Linux. The weather data moved too, to a Meteobridge Pro running Meteohub. Cron jobs called the Meteohub livedata CGI, then the Axis Dynamic Overlay API to put the weather on the stream. Same idea as 2008, just one more box in the middle.

When I see something interesting, I cut a highlight clip and add it to my [feedercam clips playlist](https://youtube.com/playlist?list=PL2JefAD0VkMMp5LlqYJFaRlLAMDfpJGp7).

## Minnesota Live

In December 2021 my neighbor told me that the feedercam had been on TV. KSTP's *Minnesota Live* was airing it as one of the live webcams they cut to during the show, and I had no idea. I emailed the show to say I'd be happy to answer any questions (yes, the birds are real.) The producer wrote back that it was one of their favorites, and asked if I'd come on.

On February 15, 2022 a KSTP photographer set up a live shot in my house, and I talked with the hosts about the camera, why I set it up, and what I've heard from people who watch it. You can [watch the interview](https://youtu.be/XGuZIXlWg6o). Until then I had no idea anyone was paying that much attention to my camera.

## The current setup

The camera today is an Axis P1375-E, with an external microphone so you can hear the birds too. I still have the same Davis Vantage Pro2, but it now feeds [WeeWX](https://weewx.com) on a Beelink mini PC, and the Zotac and the cron jobs are gone.

WeeWX doesn't have a CGI or an API to pull data from. So instead of polling it, I wrote a custom WeeWX service in Python that runs inside the WeeWX engine. It processes each incoming loop packet from the Davis console and calls the Axis API to update the overlay. I use Davis Loop2 packets, which have more precise data (they need Davis firmware v1.90 or later). On the camera, the static overlay text has a `#D` placeholder that the service fills in:

```
Overlook Circle Feedercam | Bloomington MN | %D %T | #D
```

The camera handles the date and time. The service handles the weather. The code and setup instructions are on GitHub at [webcam-weather](https://github.com/lizmstanley/webcam-weather), if you have a Davis station and an Axis camera and want to do the same thing.

## Looking back

Every version of this has been the same problem: get the weather from one box onto the picture from another box. The 2008 version did it with awk and sed on a camera with 640x480 resolution. The current version does it with a Python service and an HTTP API. The birds haven't noticed.

The stream is always up at [feedercam.overlookcircle.org](https://feedercam.overlookcircle.org). Feel free to ask me questions about the birds, the feeders, or the camera and weather station setup. And if you catch something cool, I still want to hear about it.
