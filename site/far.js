"use strict";
// More photo stores, one after another. Together they look like the first one, so the rest of the app doesn't have to know where an original lives.
// Only originals of dates go there. Daily photos and every small preview stay in the first store.
function createFarStore(client, bucket, { on }) {
  const far = /^[0-9a-f-]{36}\/far\//;
  const ask = async (body) => {
    const { data, error } = await client.functions.invoke("photo-store", { body });
    if (!error) return data;
    const said = await error.context?.json?.().catch(() => null);
    throw new Error(said?.problem ?? "offline");
  };
  async function send(owner, memoryId, id, file, type) {
    const path = owner + "/far/" + memoryId + "/" + id + "-original", place = await ask({ put: path, bytes: file.size });
    if (place.have) return path;
    const reply = await fetch(place.url, { method: "PUT", body: file, headers: { "content-type": type }, credentials: "omit" });
    if (!reply.ok) throw new Error("refused");
    await ask({ done: path });
    return path;
  }
  // Originals of this person that still sit in the first store. One without a small copy stays, because the gallery shows it from there.
  const movable = (photos, owner) => on ? photos.filter((photo) => photo.uploaded_by === owner && photo.rendition !== "daily" && photo.preview_path && !far.test(photo.original_path)) : [];
  return {
    movable,
    // The copy arrives and is measured first, then the photo points to it, and only then the old file goes. Stopping anywhere loses nothing.
    async move(photo) {
      const old = photo.original_path, { data, error } = await bucket.download(old);
      if (error || !data) throw new Error("offline");
      const path = await send(photo.uploaded_by, photo.memory_id, photo.id, data, data.type || "image/jpeg");
      const { error: refused } = await client.rpc("move_original", { p_id: photo.id, p_path: path }).then((result) => result, (failure) => ({ error: failure }));
      if (refused) throw new Error("refused");
      photo.original_path = path;
      await bucket.remove([old]).catch(() => {});
    },
    // Where an original goes. If the other stores are off, full or out of reach, the first one takes it.
    async keep(owner, memoryId, id, file, type) {
      if (on) {
        try { return await send(owner, memoryId, id, file, type); } catch (problem) { console.warn("Other stores:", problem.message); }
      }
      const path = owner + "/" + memoryId + "/" + id + "-original", { error } = await bucket.upload(path, file, { contentType: type });
      if (error && String(error.statusCode) !== "409") throw new Error("Upload failed");
      return path;
    },
    // Only for someone who erases everything they sent.
    async drop(path) {
      try { return Boolean((await ask({ drop: path })).ok); } catch (problem) { return problem.message === "missing"; }
    },
    async download(path) {
      if (!far.test(path)) return bucket.download(path);
      try {
        const { url } = await ask({ get: path }), reply = await fetch(url, { credentials: "omit" });
        if (!reply.ok) throw new Error("missing");
        return { data: await reply.blob(), error: null };
      } catch (error) { return { data: null, error }; }
    }
  };
}
