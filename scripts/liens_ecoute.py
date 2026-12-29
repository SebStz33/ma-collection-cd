"""
Liens d'écoute en ligne (Qobuz et Apple Music) : utilisé par musicbrainz.py.

D'où viennent les liens, dans l'ordre :
  1. les liens posés sur l'édition MusicBrainz trouvée ;
  2. sinon, ceux des autres éditions du même album sur MusicBrainz (le plus souvent la version
     numérique, qui porte presque toujours ces liens, alors que l'édition CD n'en a pas) ;
  3. sinon, par le code-barre Discogs du disque :
     - Apple Music : le service public de recherche d'Apple (iTunes Lookup) retrouve un album par son code-barre ;
     - Qobuz : chez les grandes maisons (Universal…), le numéro d'album Qobuz est le code-barre sur
       13 chiffres sans son chiffre de contrôle (0002894596842 pour 028945968421). On ne garde ce lien
       deviné que si la page Qobuz répond : sinon on afficherait un lien mort.
Ces deux recherches marchent quand la version numérique garde le code-barre du CD (fréquent chez les
grandes maisons, beaucoup moins ailleurs).

Seuls les liens d'écoute comptent : sur MusicBrainz, un lien est classé « streaming » (écoute) ou
« purchase for download » (achat) ; on ne garde que le premier type. Et une page boutique qui serait
classée par erreur en écoute est ramenée au lecteur : le numéro d'album est le même
(www.qobuz.com/fr-fr/album/<titre>/<numéro> -> open.qobuz.com/album/<numéro>).

Aucun jeton n'est nécessaire.
"""

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request

PLATEFORMES = ("qobuz", "apple")
TYPES_ECOUTE = ("streaming", "free streaming")  # types de lien MusicBrainz gardés

ADRESSE_APPLE = "https://itunes.apple.com/lookup"
NOM_APPLICATION = "MaCollectionCD/0.1 ( https://github.com/SebStz33/ma-collection-cd )"
PAUSE_ENTRE_REQUETES = 1.1  # secondes, par politesse envers Apple et Qobuz

_derniere_requete = 0.0
ATTENTE_MAX = 10   # secondes : au-delà, la page est considérée comme muette (lien non trouvé)
duree_totale = 0.0 # temps passé dans ces recherches, affiché en fin de recherche MusicBrainz


def lien_ecoute(adresse):
    """
    (plateforme, adresse du lecteur) pour un lien Qobuz ou Apple Music, sinon None.
    Les pages boutique sont ramenées au lecteur (même numéro d'album).
    """
    morceaux = urllib.parse.urlparse(adresse or "")
    hote, chemin = morceaux.netloc.lower(), morceaux.path
    if hote == "qobuz.com" or hote.endswith(".qobuz.com"):
        # open.qobuz.com/album/<n°>, play.qobuz.com/album/<n°>, www.qobuz.com/fr-fr/album/<titre>/<n°>
        trouve = re.search(r"/album/(?:[^/]+/)?([0-9a-zA-Z]+)/?$", chemin)
        if trouve:
            return "qobuz", "https://open.qobuz.com/album/%s" % trouve.group(1)
    if hote in ("music.apple.com", "itunes.apple.com", "geo.music.apple.com"):
        # music.apple.com/fr/album/<titre>/<n°>, itunes.apple.com/album/id<n°>
        trouve = re.search(r"/album/(?:[^/]+/)?(?:id)?(\d+)/?$", chemin)
        if trouve:
            return "apple", "https://music.apple.com/fr/album/%s" % trouve.group(1)
    return None


def liens_de_relations(relations):
    """Liens d'écoute ({plateforme: adresse}) parmi les relations d'URL d'une édition MusicBrainz."""
    liens = {}
    for relation in relations or []:
        if relation.get("type") not in TYPES_ECOUTE:
            continue
        trouve = lien_ecoute((relation.get("url") or {}).get("resource"))
        if trouve and trouve[0] not in liens:
            liens[trouve[0]] = trouve[1]
    return liens


def manquantes(liens):
    """Plateformes qui n'ont pas encore de lien."""
    return [p for p in PLATEFORMES if not liens.get(p)]


# ---------------------------------------------------------------------------
# Recherche par code-barre
# ---------------------------------------------------------------------------

def lire(adresse):
    """(code HTTP, texte) d'une page ; (None, "") si le réseau ne répond pas. Une requête par seconde au plus."""
    global _derniere_requete
    attente = PAUSE_ENTRE_REQUETES - (time.time() - _derniere_requete)
    if attente > 0:
        time.sleep(attente)
    _derniere_requete = time.time()
    requete = urllib.request.Request(adresse, headers={"User-Agent": NOM_APPLICATION})
    global duree_totale
    try:
        with urllib.request.urlopen(requete, timeout=ATTENTE_MAX) as reponse:
            return reponse.status, reponse.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as erreur:
        return erreur.code, ""
    except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
        return None, ""
    finally:
        duree_totale += time.time() - _derniere_requete


def chiffres(code):
    """Le code-barre en chiffres seuls (« 0 28945 96842 1 » -> « 028945968421 »), ou None."""
    seuls = re.sub(r"\D", "", code or "")
    return seuls if 8 <= len(seuls) <= 14 else None


def apple_par_code_barre(codes):
    """Lien Apple Music d'un album retrouvé par l'un de ses codes-barres, sinon None."""
    for code in codes:
        statut, texte = lire("%s?%s" % (ADRESSE_APPLE, urllib.parse.urlencode(
            {"upc": code, "entity": "album", "country": "fr"})))
        if statut != 200:
            continue
        try:
            resultats = json.loads(texte).get("results") or []
        except ValueError:
            continue
        for resultat in resultats:
            if resultat.get("wrapperType") == "collection":
                trouve = lien_ecoute(resultat.get("collectionViewUrl"))
                if trouve:
                    return trouve[1]
    return None


def qobuz_par_code_barre(codes):
    """
    Lien Qobuz deviné à partir d'un code-barre (numéro d'album = code sur 14 chiffres moins le chiffre de
    contrôle), gardé seulement si la page de l'album répond ; sinon None.
    """
    for code in codes:
        numero = code.zfill(14)[:-1]
        statut, _ = lire("https://www.qobuz.com/fr-fr/album/-/%s" % numero)
        if statut == 200:
            return "https://open.qobuz.com/album/%s" % numero
    return None


def completer_par_code_barre(liens, codes_barres):
    """Ajoute à `liens` les plateformes encore sans lien, retrouvées par code-barre."""
    codes = []
    for code in codes_barres or []:
        propre = chiffres(code)
        if propre and propre not in codes:
            codes.append(propre)
    if not codes:
        return liens
    liens = dict(liens)
    if not liens.get("apple"):
        lien = apple_par_code_barre(codes)
        if lien:
            liens["apple"] = lien
    if not liens.get("qobuz"):
        lien = qobuz_par_code_barre(codes)
        if lien:
            liens["qobuz"] = lien
    return liens
