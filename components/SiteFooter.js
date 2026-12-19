export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        Film- és sorozatadatok forrása:{' '}
        <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
          TMDB
        </a>
        . Ez az alkalmazás a TMDB API-t használja, de a TMDB nem támogatja és nem tanúsítja.
        <br />
        Értékelések:{' '}
        {/* az IMDb-érték az IMDb napi adatfájljából, a Metacritic az OMDb-ből jön (a Beállítások Névjegye részletezi) */}
        <a href="https://developer.imdb.com/non-commercial-datasets/" target="_blank" rel="noopener noreferrer">
          IMDb
        </a>{' '}
        és{' '}
        <a href="https://www.omdbapi.com/" target="_blank" rel="noopener noreferrer">
          OMDb API
        </a>
        . Hol nézhető:{' '}
        {/* a szolgáltatói adatok forrása (TMDB-feltétel; a lista „Hol nézhető?” szűrője is ezt használja – terv-3 144) */}
        <a href="https://www.justwatch.com/hu" target="_blank" rel="noopener noreferrer">
          JustWatch
        </a>
        .
      </p>
      {/* jobbra lent (Norbi kérése, 2026-10-05) */}
      <span className="sponsor">
        sponsored by{' '}
        <a href="https://www.adertis.hu" target="_blank" rel="noopener noreferrer">
          ADERTIS
        </a>
      </span>
    </footer>
  );
}
