// Reviewed section credits only, with deliberately unassigned passages.
// Times in seconds are checks against the *source* LRC, never playback cues.
// A mixed section credit is not enough to assign each line in that section.
export type Credits = {
  title: string; artists: string[]; duration: number; anchors: number[]
  sections: [number, number, string][]
}
export const vocalCredits: Credits[] = [
  // https://i-m-i.ru/news/bulanova-recap
  // https://aha-music.com/03b9f4132c98a4b55db3ba341b4ce35a
  // https://www.youtube.com/watch?v=L7aVZEImJC4 (section credits only)
  // The first verse continues DEAD BLONDE's part. GSPD takes the second.
  { title:'Никому не говори!', artists:['GSPD','DEAD BLONDE'], duration:186,
    anchors:[6.8,27,45.6,51.9,76.2,104.3,132.4,150.9],
    sections:[[26.6,50,'DEAD BLONDE'],[51,79,'DEAD BLONDE'],[103,131,'GSPD'],[132,156,'DEAD BLONDE']] },
  // https://lyricstranslate.com/en/pinkpantheress-stateside-zara-larsson-lyrics
  // https://www.musica.com/letras.asp?letra=2636199
  // The original solo release has a different title and different cues.
  { title:'Stateside + Zara Larsson', artists:['PinkPantheress','Zara Larsson'], duration:185,
    anchors:[9.1,16.7,33.1,47.9,63.5,94.7,123.1,166.7],
    sections:[[0,16,'Both'],[16,32,'PinkPantheress'],[32,40,'Zara Larsson'],[40,47,'Both'],
      [47,63,'PinkPantheress'],[94,135,'Zara Larsson'],[166,182,'Zara Larsson']] },
  // https://www.capitalfm.com/news/lady-gaga-bruno-mars-die-with-a-smile-lyrics-meaning/
  // https://themusicalhype.com/lady-gaga-bruno-mars-die-with-a-smile-song-review/
  { title:'Die With A Smile', artists:['Lady Gaga','Bruno Mars'], duration:252,
    anchors:[9.2,29.4,44.8,85,106.9,122.3,190.9,227.3],
    sections:[[8,79,'Bruno Mars'],[80,96,'Lady Gaga'],[106,149,'Both']] },
  // https://www.piano-composer-teacher-london.co.uk/rain-on-me-by-lady-gaga-feat-ariana-grande/
  { title:'Rain On Me', artists:['Lady Gaga','Ariana Grande'], duration:182,
    anchors:[1.9,19,32.6,64.7,79.6,94.5,134.3,150.6],
    sections:[[0,48,'Lady Gaga'],[63.5,78,'Ariana Grande'],[94,110,'Both']] },
  // https://lyricsweb.com/song/lady-gaga/lady-gaga-telephone
  // https://nexus.radio/news/telephone-lady-gagas-jaw-dropping-hit-that-just-wont-stop-calling
  { title:'Telephone', artists:['Lady Gaga','Beyoncé'], duration:222,
    anchors:[24,47.6,63.5,94.8,134.3,150,181.3,214.4],
    sections:[[7,93,'Lady Gaga'],[94,117,'Beyoncé']] },
  // https://lyricstranslate.com/en/lady-gaga-shallow-lyrics.html
  { title:'Shallow', artists:['Lady Gaga','Bradley Cooper'], duration:216,
    anchors:[15.5,35,65.6,85,105,125.3,165,185.5],
    sections:[[14,54,'Bradley Cooper'],[64,123,'Lady Gaga'],[124,143,'Both'],
      [146,183,'Lady Gaga'],[184,202,'Both']] },
  // https://prolyrical.com/just-dance-lyrics-red-wine-lyrics-lady-gaga/
  // https://en.wikipedia.org/wiki/Just_Dance_(song)
  { title:'Just Dance', artists:['Lady Gaga',"Colby O'Donis",'Akon'], duration:243,
    anchors:[33.3,47.9,87.2,115.6,131.7,147.1,179.9,211.6],
    sections:[[32,62,'Lady Gaga'],[86,112,'Lady Gaga'],[115,145,"Colby O'Donis"],
      [179,194,'Lady Gaga'],[211,233,'Lady Gaga']] },
  // https://kgasa.com/lady-gaga-blackpink-sour-candy/
  { title:'Sour Candy', artists:['Lady Gaga','BLACKPINK','Jennie','Lisa','Rosé','Jisoo'], duration:158,
    anchors:[6.8,24.7,43.6,64.7,84,108.5,124.6,144.9],
    sections:[[6,16,'Jennie'],[64,123,'Lady Gaga'],[140,155,'Lady Gaga']] },
  // https://www.lyricskid.com/lyrics/lady-gaga-lyrics/sine-from-above-lyrics.html
  // https://justrandomthings.com/2020/05/29/lady-gaga-elton-john-sine-from-above-lyrics-meaning-song-review/
  { title:'Sine From Above', artists:['Lady Gaga','Elton John'], duration:245,
    anchors:[15.9,40.3,70,101.8,131.8,155.9,184.9,219.2],
    sections:[[6,84,'Lady Gaga'],[101,115,'Elton John'],[131,194,'Both'],[218,239,'Lady Gaga']] },
  // https://songsear.ch/song/Lady-Gaga/Starstruck/2472202
  { title:'Starstruck', artists:['Lady Gaga','Flo Rida','Space Cowboy'], duration:219,
    anchors:[2.5,23.8,56.3,92.9,114.1,130.3,153.7,182],
    sections:[[0,35,'Lady Gaga'],[55,74,'Lady Gaga'],[92,129,'Flo Rida'],[148,185,'Lady Gaga']] },
  // The word-timed edition includes a longer transition before the rap.
  { title:'Starstruck', artists:['Lady Gaga','Flo Rida','Space Cowboy'], duration:219,
    anchors:[2.9,24.2,57,96.2,117,133.3,156.3,189.3],
    sections:[[0,35,'Lady Gaga'],[56,75,'Lady Gaga'],[95.5,132,'Flo Rida'],[151,188,'Lady Gaga']] },
  // https://www.musica.com/letras.asp?letra=2616455
  // https://www.hercampus.com/culture/rose-bruno-mars-apt-lyrics-explained/
  { title:'APT.', artists:['ROSÉ','Bruno Mars'], duration:170,
    anchors:[6.7,19.5,32.5,61.4,71.1,93.7,129,148.5],
    sections:[[6,57,'ROSÉ'],[58.8,63,'Bruno Mars'],[70.5,96,'Both'],[128.5,141,'Both']] },
  // https://lyricstranslate.com/en/weeknd-save-your-tears-remix-lyrics.html
  { title:'Save Your Tears (Remix)', artists:['The Weeknd','Ariana Grande'], duration:191,
    anchors:[8.5,25,48.4,65.6,82,106.1,130,162.6],
    sections:[[8,24,'The Weeknd'],[24,64,'Both'],[65,129,'Ariana Grande']] },
  // https://lyricstranslate.com/ru/dead-blonde-pervaya-diskoteka-lyrics.html
  // https://lyricsweb.com/song/dead-blonde/dead-blonde-and-gspd-first-disco
  { title:'Первая дискотека', artists:['DEAD BLONDE','GSPD'], duration:193,
    anchors:[1.5,25.3,48.5,68.5,83.2,105.9,140.3,175.1],
    sections:[[0,4,'GSPD'],[24,82,'DEAD BLONDE'],[82,151,'GSPD'],[174,187,'DEAD BLONDE']] },
  // https://zaycev.net/pages/248835/24883531.shtml
  { title:'Выпускница', artists:['GSPD','DEAD BLONDE'], duration:169,
    anchors:[3.5,26,50,62.6,87.8,112.5,125.9,144.4],
    sections:[[62,74,'DEAD BLONDE'],[112,124,'GSPD'],[125,150,'DEAD BLONDE']] },
  // https://naizust.com/gspd-u-rossii-tri-puti/
  // https://tekstygruppy.ru/gspd/u-rossii-tri-puti.html
  { title:'У России три пути', artists:['GSPD','DEAD BLONDE'], duration:166,
    anchors:[3.9,29.1,41.3,53.3,89.2,113,138.8,147.9],
    sections:[[52,64,'DEAD BLONDE'],[112,127,'Both'],[138,150,'GSPD']] },
]
