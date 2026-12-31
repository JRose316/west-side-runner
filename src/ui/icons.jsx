const PATHS = {
  temp:'<path d="M14 14.800V5a2 2 0 0 0-4 0v9.800a4 4 0 1 0 4 0Z"/><path d="M12 9v8"/>',
  rain:'<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11Z"/>',
  snow:'<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
  wind:'<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/>',
  gust:'<path d="M2 7h9a2.500 2.500 0 1 0-2.500-2.500"/><path d="M2 11.500h16a3 3 0 1 0-3-3"/><path d="M2 16h11a2.500 2.500 0 1 1-2.500 2.500"/><path d="M18 16h4"/>',
  dew:'<path d="M9 3.500s4.500 5 4.500 8.300a4.500 4.500 0 0 1-9 0C4.500 8.500 9 3.500 9 3.500Z"/><path d="M17.500 12.500s3 3.300 3 5.400a3 3 0 0 1-6 0c0-2.100 3-5.400 3-5.400Z"/>',
  sliders:'<g stroke-width="2.2"><path d="M3 7h9M18 7h3M3 17h3M12 17h9"/><circle cx="15" cy="7" r="2.7"/><circle cx="9" cy="17" r="2.7"/></g>',
  thumb:'<path d="M7 11v9H4v-9h3Zm0 0 4-8a2.500 2.500 0 0 1 2.500 2.500V9H19a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 17.800 20H7"/>',
  share:'<path d="M12 15V3M7.500 7 12 2.800 16.500 7"/><path d="M6 11H4.500v10h15V11H18"/>',
  down:'<path d="M5 9l7 7 7-7"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  minus:'<path d="M5 12h14"/>', plus:'<path d="M5 12h14M12 5v14"/>',
  pin:'<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
  alert:'<path d="M12 3 2.500 20h19L12 3Z"/><path d="M12 10v4.500M12 17.300v.2"/>',
};
export const Icon = ({ n, s = 24, className = "" }) =>
  <svg className={"i " + className} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html:PATHS[n] }} />;

/* Points the way the air is moving. Forecasts give the direction the wind comes from, so it's turned around */
export const WindArrow = ({ from }) => <svg className="arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500 20.500 13H15v9.500H9V13H3.500Z" transform={`rotate(${from + 180} 12 12)`} /></svg>;
