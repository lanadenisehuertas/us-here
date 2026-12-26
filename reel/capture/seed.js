// Added after preview.js: the same made-up workspace, with the film's two people and what they send.
{
  const make = createPreview, who = new URLSearchParams(location.search).get("who") || "her";
  createPreview = function (day, member = "a", state = null) {
    const client = make(day, member, state);
    if (state) return client;
    const { db } = client.state, other = who === "her" ? "him" : "her", back = (days) => new Date(Date.parse(day + "T00:00:00Z") - days * 864e5).toISOString().slice(0, 10), ago = (minutes) => new Date(Date.now() - minutes * 6e4).toISOString();
    db.member_profiles = [[who, "a", "tuft"], [other, "b", "none"]].map(([one, user_id, hair]) => ({ user_id, name: "", color: reelCast[one].color, hair, look: { ...starterLook, ...reelCast[one].look } }));
    db.day_shots = db.day_shots.filter((row) => row.day !== day);
    Object.assign(db.daily_photos.find((row) => row.day === day), { photo_path: reelCast.photos[other], note: "" });
    db.since = back(reelCast.together);
    const { title, artist } = reelCast.song;
    db.music_shares = [{ id: "song-1", user_id: "b", link: "https://music.apple.com/us/album/sample/1?i=1", label: "this is so us", title: title + " by " + artist, clip: "1", created_at: ago(300) }];
    // His phone already has her note, song and date, because she sent them earlier in the film.
    db.asks = who === "her" ? [] : [{ id: "note-1", from_user: "b", kind: "note", body: reelCast.note, send_at: ago(40), answer: null }];
    db.plans = who === "her" ? [] : [{ id: "l1", created_by: "b", title: reelCast.date, link: "", place: "", latitude: null, longitude: null, day: back(-reelCast.dateIn), starts: "19:00:00", price_low: null, price_high: null, currency: "PHP", price_for: "person", price_seen: null, steps: "", note: "", version: 1, created_at: ago(90) }];
    db.promises = db.promises.filter((row) => row.id !== "pt");
    db.promises[0].body = reelCast.promise;
    return client;
  };
}
