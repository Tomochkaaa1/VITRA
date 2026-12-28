// Reviewed section credits only, with deliberately unassigned passages.
// Times in seconds are checks against the *source* LRC, never playback cues.
// A mixed section credit is not enough to assign each line in that section.
export type Credits = {
  title: string; artists: string[]; duration: number; anchors: number[]
  sections: [number, number, string][]
}
export const vocalCredits: Credits[] = [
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
]
