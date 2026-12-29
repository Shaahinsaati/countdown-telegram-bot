// endpoints/op.js — Mini App add/edit/delete. Returns the fresh list so
// the client can reconcile server ids. Validation mirrors bot.py; a
// refusal is an EndpointError carrying bot.py's user-facing message.
import { EndpointError } from 'sdk';
import { applyOp, clientList, getPrefs } from '../lib/store.js';

export default async function (input, ctx) {
  const chatId = ctx.initData.user.id;
  const { ok, message } = await applyOp(chatId, input);
  if (!ok) throw new EndpointError(message, { code: 'BAD_OP' });
  return {
    ok: true, message,
    items: await clientList(chatId),
    prefs: await getPrefs(chatId),
  };
}
