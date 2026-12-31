// Popular routes to pick on the route trial, by city. Lines follow OpenStreetMap paths (© OpenStreetMap contributors), checked 2026-12-31.
// Their lengths match the parks' own figures: the reservoir 1.58 miles, Central Park 6.1, Prospect Park 3.36.
// note: it can only be run in the direction drawn
import { miles } from "./route.js";

const NEAR = 25; // miles from you
const CITIES = [{ name:"New York", at:[40.74, -73.98], routes:[
  { id:"reservoir", popular:true, name:"Central Park Reservoir", line:"etcxlAraialCtHc]Jm]uFuZkO{Uy|FwwDmNmCws@Dkr@gQsLPqJ`E{IvNwBbNp@zSjNrk@fB`]sBp`@qLth@k@nPnBbZdJpU|RnWhDjNr@rP{@p[|Bpp@uCra@?pNvDv\\hIfVdM~PnSjM|gCz_@tLShDkBjLyL`N}SvPgb@hJ}^~J_l@vNw]dKaNhSyObj@yQbImJ|GkP",
    note:"Runners go counterclockwise on the reservoir track." },
  { id:"parkfull", popular:true, name:"Central Park full loop", line:"ymvwlApo_blChS|GdK`KlF`NdJfk@fKzQxq@de@~oAnc@l[hRzStTh_@fp@|j@hu@ha@v_@n[`PbOjBvI_B`V_NnN_OxSi]vQw`@jNob@`EsSpByV]gYqJcSuKeKij@{Vat@qa@qSeRiTc\\cFmWL{[pDeQdNo`@~Ak\\eGiZ_Qk\\wQgNy`@gR_IoHaKcPmYet@oHcKmN_Lo]yOc[uFoOtAec@jRkPJ{K{Bgf@oc@gN}WiN_a@}IqLuPcEaVdCoGc@axAyb@qs@oc@{b@wk@yYoXev@c_@u_@gX{JoLyG_NgM}i@cDm]fFgx@MyOmFaXwI{M}wGqmE{\\kQyT_Dud@bBga@qImNI}ThGi[`WkNFkOcCub@kU{ZyUkTmUyo@o{@kNsLiNkCyh@pD{hA_PsOcJcMiOaKmTaFqQiHwOaIqE}Fk@qM|DiJdPiAdMnA|R`GrR~MhVdBbMg@dKyBbIuDxFsFjCoHV_HkBkm@ko@uj@}[u_@sFyFl@}JrG{[|c@cNn[qE|PeHrh@yCvm@_F`[VbLlDjMrJ|MrKzGtL|BlJg@zGiCzHyI|CaIbJ{j@lGeKvGeFnJ{BtXLjb@uM`PN|MzExS|RzLvTbGhRzIfg@~GzPzNvNb_@fO`JfLvEbL|SpcAlKnUtJbNrKbKb]nTf|@r_@vStNrPzTjRxg@pSjS|UrFbf@mBzNhD~IfG~LfS~Sp~@bOf`@zRrYnX~Wh_@fTv^bGn[oBh{@mVfRB`RzFjZlTrUlUxT`]pPd`@dRxSdKnErMhBhj@uBvJj@jL|CxPtLfNjPlr@tjAn_AjaAdm@pnAfThV|SdJ|V~BjiAkHvXd@" },
  { id:"hudson", popular:true, name:"Hudson River, 72nd Street to Chambers Street", line:"_y}wlArr|blClpB`tAdbDbrBn}AhhA}@nCr@~CbGrKz{ApcAvUbIfhAlIh\\fMjK{CrgBjgAnhEfrCpKfLpu@zh@bm@naAoA|KnA}K`a@dl@jm@fh@lhAnq@nmJfiGt\\tM`oEzkAdk@BvRsEjZlDh_@_RpCqD|C_MpLuAjoExd@tk@pNdKkDd|AdQp`@zI|iAfObr@~^|u@pRzUj@`jAuEleB|Fnv@nFzhAnBfxAdJlz@zAdlBrI~RnClpApDhcC~P~|AbOrjEvh@lIbDnnAxPv^pCtcDti@gSfl@" },
  { id:"prospect", popular:true, name:"Prospect Park loop", line:"i~fqlAtp{alCrT`J|a@fHtd@z@v_AcHnSrA|UzIhOlMl`@dd@bs@ra@vV~ShQvSfTn]`O`\\ha@xiAhMdU`J`KzRbPtPvFp]i@tRcKnOcUbKw\\dF_m@xKc`@n_@sh@~b@_aAjPqO`LoGdNoCpkApBh[kAb[yKxl@ep@pO}K~JoD|ScA|r@zLt_@@jMuB~LyGtRgRpH{NrGu^kAmYoCgS{Ig\\mGkNcj@a|@mPob@wJqe@kMqmAcKmi@oNwa@q[gh@go@qf@_j@{Vy_@yEaQ?uTvCynAlf@mJb@{WuCoSvCusA`r@kdBpt@sObBmc@Y{OpBqcC`cAiUxQqSn[mRt^kUbo@mGrHkMhHcNlBq^l@aa@~PmNzAcRmD_c@kViWoHyT`AuLxGeLjPuFt[Dv[vHp_@hQvPll@|\\zf@bj@zInF" },
  { id:"bridge", popular:true, name:"Brooklyn Bridge, Manhattan to Brooklyn", line:"gs{slAlazclCD`FoIhVnBhBnK|@~HsAlHoEx_HkiJ|N}W~B_@laAirAzuB_uCvCy@vEoGp@cEpqD__Fjc@_q@`|@zAFuIvBPjAmk@" },
] }];
export const popularNear = place => { const city = place && CITIES.find(c => miles(c.at, [place.lat, place.lon]) <= NEAR); return city ? { city:city.name, routes:city.routes } : null; };
