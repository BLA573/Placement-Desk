export async function fictionalPhotos() {
  const documents = [
    ['Fictional passport', 'Full name: Hana Example', 'Passport number: DEMO-7842'],
    ['Fictional visa', 'Holder name: Hana Example', 'Passport number: DEMO-7842', 'Valid until: 2030-11-26'],
  ];
  return Promise.all(documents.map(async (lines, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1150; canvas.height = 620;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot prepare the sample photos.');
    context.fillStyle = 'white'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#171717';
    for (const [row, line] of [...lines, 'Training copy only'].entries()) {
      context.font = `${row === 0 ? 'bold 48' : '38'}px Arial, sans-serif`;
      context.fillText(line, 54, 90 + row * 95);
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not prepare the sample.')), 'image/png'));
    return new File([blob], `fictional-page-${index + 1}.png`, { type: 'image/png' });
  }));
}
