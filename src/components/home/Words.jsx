import { Fragment } from 'react';

/* Découpe un titre en mots (<span class="w">) pour l'apparition mot à mot.
   `lines` : une chaîne, ou un tableau de lignes séparées par un <br />. */
export default function Words({ lines }) {
  let i = 0;
  const arr = Array.isArray(lines) ? lines : [lines];
  return arr.map((line, li) => (
    <Fragment key={li}>
      {li > 0 && <br />}
      {line.split(' ').map((w, wi) => (
        <Fragment key={wi}>
          {wi > 0 && ' '}
          <span className="w" style={{ '--i': i++ }}>{w}</span>
        </Fragment>
      ))}
    </Fragment>
  ));
}
