// endpoints/list.js — Mini App initial load. ctx.initData.user is verified
// by the platform; its id is the chat_id, exactly like the old bot.
import { getPrefs, clientList } from '../lib/store.js';

export default async function (input, ctx) {
  const chatId = ctx.initData.user.id;
  const prefs = await getPrefs(chatId);
  return { items: await clientList(chatId), prefs };
}
