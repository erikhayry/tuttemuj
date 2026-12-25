// Swedish word rules for sensitive content (#210). Patterns run on lower-case text. Swedish builds
// compounds (rånmord, ihjälskjuten), so most match inside a word; the lookarounds cut known traps.
import type { SensitiveCategory } from "@tuttemuj/schema";

export const SENSITIVE_RULES: Record<SensitiveCategory, readonly RegExp[]> = {
  suicide: [
    /självmord|självspilling|(tar|tog|tagit) (sitt liv|livet av sig)|för egen hand/,
    /(häng|dränk|skjut|sköt|skjöt)(de|te|er)? sig(?! (fram|in|upp|på))/,
  ],
  killing: [
    // Not "smord" (anointed) and not "mordbrand" (plain arson).
    /(?<!s)mord(?!brand)|(?<!s)mörd/,
    // Not "dråplig" (funny).
    /dråp(?!lig)|(?<![a-zåäö])dräp(a|er|te|tes|t|ts)(?![a-zåäö])/,
    /(?<![a-zåäö])(dödade|dödades|dödats|dödas)(?![a-zåäö])|dödligt (sårad|skadad)/,
    /ihjäl(?!frus)|till döds|bragt?(es|s)? om livet/,
    // "sköts upp" means postponed, so a bare "sköts" is not enough.
    /(?<![a-zåäö])(skjuten|skjutna|skjutits|skjutas)(?![a-zåäö])|sk[jö]{1,2}ts (av|i|till|ned|ner|på isen)(?![a-zåäö])|dödsskot|dödsskjut/,
    /sk[jö]{1,2}t [a-zåäö-]*guvernör|döda (krigs)?fångar/,
  ],
  execution: [
    /avrätt|arkebuser|halshugg|halshögg|stupstock|dödsstraff|dödsdom|dömde?s? till döden/,
    /(?<![a-zåäö])(hängdes|hängts)(?! (upp|på|över|ut)(?![a-zåäö]))(?![a-zåäö])|häxbål|brändes på bål/,
  ],
  accident: [
    /omkom|drunk?n|förolyck|dödsolyck|dödsbrand|innebrän|frös ihjäl|ihjälfrus|svalt ihjäl/,
    /med (man och (allt|mus)|alla ombord)|dödlig[a-zåäö]* ?[a-zåäö]*olyck/,
    /(miste|förlorade|satte|sätta|mista) livet|livet till spillo|mötte (sin )?död|krävde .{0,30}(människoliv|dödsoffer)|dödsoffer/,
    /(dog|avled|död|döden)(?![a-zåäö]).{0,50}(olyck|skottskad|brännskad|skadorna|branden|explosion)/,
    /(olyck|skottskad|brännskad|explosion).{0,60}(?<![a-zåäö])(dog|avled|döden|dödlig)/,
  ],
  war: [
    /stupade|stupat(?![a-zåäö])|massaker|massmord|folkmord|krigsförbryt|tortyr|tortera/,
    /fångläg(er|ret)|koncentrationsläger/,
  ],
};
