// A sentence or two on the satellites people use most, by catalogue number. t: the text, u: where to read more.
// Every fact was checked against the linked page or another source on 18 December 2026. What is working now is left to
// AMSAT's reports, which are live, so keep anything that will date out of here.
const ABOUT = (() => {
  const TEVEL = { t: 'One of nine small Israeli satellites built by Tel Aviv University with schools and towns. All nine share one FM channel.', u: 'https://www.amsat.org/two-way-satellites/tevel2-constellation/' };
  const METOP = { t: "One of Europe's polar weather satellites. It sends pictures near 1.7 GHz only, so a 137 MHz antenna won't hear it.", u: 'https://www.eumetsat.int/our-satellites/metop-series' };
  return {
    25544: { t: 'The International Space Station. It carries amateur radio for school contacts, and an FM repeater and packet when they are switched on. It is also the brightest satellite you can see.', u: 'https://www.ariss.org/current-status-of-iss-stations.html' },
    48274: { t: "China's space station, with a crew on board. It is easy to see with your own eyes.", u: 'https://amsat-uk.org/tag/tiangong/' },
    27607: { t: 'A Saudi satellite with an FM repeater. If it is quiet, a two second carrier with a 74.4 Hz tone starts its ten minute timer. After that it needs a 67 Hz tone.', u: 'https://www.amsat.org/two-way-satellites/so-50-satellite-information/' },
    101101: { t: 'A Spanish satellite with an FM voice repeater. Its owner asks people not to use voice on Wednesdays.', u: 'https://www.amsat.org/live-fm-satellites/' },
    43017: { t: "An FM repeater built by AMSAT. Its battery is failing, so it should only be used when it's in sunlight.", u: 'https://www.amsat.org/two-way-satellites/ao-91/' },
    7530: { t: 'An amateur satellite that fell silent in 1981 and came back to life in 2002. Its battery is dead, so it works only in sunlight. It carries SSB and Morse.', u: 'https://www.amsat.org/two-way-satellites/ao-7/' },
    44909: { t: 'Built with students in Siberia, and still attached to the rocket stage that launched it. It carries SSB and Morse, and its high orbit gives long passes.', u: 'https://www.amsat.org/two-way-satellites/rs-44/' },
    24278: { t: 'A Japanese satellite for SSB and Morse. Its batteries have failed, so it works only in sunlight and has quiet spells.', u: 'https://www.amsat.org/two-way-satellites/fo-29-jas-2/' },
    43803: { t: "Jordan's first satellite, named after King Hussein, whose callsign was JY1. It carries SSB and Morse.", u: 'https://www.amsat.org/two-way-satellites/jo-97/' },
    39444: { t: "FUNcube-1, built by AMSAT-UK and AMSAT-NL for schools. It sends data in sunlight and carries SSB and Morse when it's in shadow.", u: 'https://www.amsat.org/two-way-satellites/ao-73-funcube-1/' },
    44881: { t: 'A Chinese science satellite that also carries SSB and Morse. Its transponder switches on and off every few seconds.', u: 'https://www.amsat.org/two-way-satellites/to-108/' },
    22825: { t: 'An FM repeater on a commercial satellite. It failed in 2012 and was revived in 2020 with a new operating system in four kilobytes. AMSAT now lists it as not working.', u: 'https://www.amsat.org/two-way-satellites/ao-27/' },
    43678: { t: 'A Philippine satellite that photographs the Earth. Its FM repeater runs to a timetable.', u: 'https://philsa.gov.ph/news/7-years-in-space-diwata-2-deploys-its-solar-array-panels/' },
    61781: { t: 'Built by universities in China and Russia. It has an FM repeater that needs a 67 Hz tone, and it also sends pictures.', u: 'https://www.amsat.se/2024/11/29/asrtu-1-designated-asrtu-oscar-123/' },
    36122: { t: "China's first amateur satellite. Its repeaters no longer switch on reliably, but its Morse beacon may still be heard.", u: 'https://www.arrl.org/news/chinese-satellite-xw-1-receives-oscar-designation' },
    43700: { t: 'The first amateur transponder that stays in one place in the sky. You send on 2.4 GHz and listen on 10 GHz, and it covers everywhere from Brazil to Thailand.', u: 'https://amsat-uk.org/satellites/geo/eshail-2/' },
    59112: { t: 'Built by the University of Würzburg to try out artificial intelligence in orbit. It relays packet messages on 145.825 MHz and sometimes sends pictures.', u: 'https://informatik.uni-wuerzburg.de/en/aerospaceinfo/staff/kayal/research-activities/sonate-2/information-for-radio-amateurs' },
    53109: { t: 'Built in Italy, and the first amateur satellite in a medium orbit, about 6,000 km up. It fell silent in 2024.', u: 'https://amsat-uk.org/2024/09/15/greencube-io-117-update/' },
    57166: { t: 'A Russian weather satellite that sends live pictures on 137.9 MHz. An SDR and a simple V-shaped dipole will receive them.', u: 'https://space.oscar.wmo.int/satellites/view/meteor_m_n2_3' },
    59051: { t: 'A Russian weather satellite that sends live pictures on 137.9 MHz. An SDR and a simple V-shaped dipole will receive them.', u: 'https://space.oscar.wmo.int/satellites/view/meteor_m_n2_4' },
    38771: METOP, 43689: METOP,
    46494: { t: 'A small satellite built by Novosibirsk State University. It sends data by LoRa near 436.7 MHz.' },
    20580: { t: 'The space telescope. Its orbit stays near the equator, so you need to be well south of the UK to see it.', u: 'https://science.nasa.gov/mission/hubble/' },
    63213: TEVEL, 63214: TEVEL, 63215: TEVEL, 63217: TEVEL, 63218: TEVEL, 63219: TEVEL, 63237: TEVEL, 63238: TEVEL, 63239: TEVEL
  };
})();
