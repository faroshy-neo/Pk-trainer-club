// Ribbons de fidelidade: imagens reais enviadas pelo usuário (uma por elo),
// recortadas só na parte colorida — sem o texto acima e sem o fundo branco
// (PNG com transparência em client/src/assets/ribbons/).
import campeaoUrl from "../assets/ribbons/campeao.png";
import desenvolvedorUrl from "../assets/ribbons/desenvolvedor.png";
import liderUrl from "../assets/ribbons/lider.png";
import mestreUrl from "../assets/ribbons/mestre.png";
import treinadorUrl from "../assets/ribbons/treinador.png";

export const RIBBON_IMAGES: Record<string, string> = {
  treinador: treinadorUrl,
  lider: liderUrl,
  campeao: campeaoUrl,
  mestre: mestreUrl,
  // Ribbon especial de Desenvolvedor (verde e dourada, </> no centro):
  // imagem real enviada pelo usuário, recortada só na parte colorida —
  // sem o texto DESENVOLVEDOR acima e sem o fundo branco. Vai junto com
  // o cargo de dev (Neo e Faryt), ao lado das ribbons de fidelidade.
  desenvolvedor: desenvolvedorUrl,
};
