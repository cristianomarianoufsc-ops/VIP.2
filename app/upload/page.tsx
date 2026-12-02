'use client';

import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Copy,
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  Image as ImageIcon,
  UploadCloud,
  ArrowUpRight,
  LoaderCircle,
  Sparkles,
} from 'lucide-react';

interface UploadedImage {
  shortId: string;
  fileName: string;
  shortUrl: string;
  imageUrl: string;
  createdAt: string;
  fileSize?: number;
}

interface UploadError {
  message: string;
  detail?: string;
}

export default function Upload() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<UploadError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Carregar imagens iniciais da API
  useEffect(() => {
    async function fetchImages() {
      try {
        const response = await fetch('/api/images');
        if (response.ok) {
          const data = await response.json();
          setImages(data);
        }
      } catch (err) {
        console.error('Erro ao carregar imagens:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchImages();
  }, []);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setSuccess(null);

    try {
      // Validação no cliente (feedback imediato)
      const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
      const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

      if (file.size > MAX_FILE_SIZE) {
        throw new Error(
          `Arquivo muito grande. Tamanho máximo: 5MB. Tamanho do seu arquivo: ${(file.size / 1024 / 1024).toFixed(2)}MB`
        );
      }

      if (!ALLOWED_TYPES.includes(file.type)) {
        throw new Error(
          `Tipo de arquivo não permitido. Tipos aceitos: JPEG, PNG, WebP, GIF. Seu arquivo: ${file.type}`
        );
      }

      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || data.error || 'Erro ao enviar imagem');
      }

      const newImage: UploadedImage = {
        shortId: data.shortId,
        fileName: data.fileName,
        shortUrl: data.shortUrl,
        imageUrl: data.imageUrl,
        createdAt: new Date().toISOString(),
        fileSize: data.fileSize,
      };

      setImages([newImage, ...images]);
      setSuccess(`Imagem "${file.name}" enviada com sucesso!`);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Limpar mensagem de sucesso após 5 segundos
      setTimeout(() => setSuccess(null), 5000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro desconhecido ao enviar imagem';
      setError({
        message: 'Erro ao enviar imagem',
        detail: errorMessage
      });
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
    }
  };

  const copyToClipboard = (url: string) => {
    navigator.clipboard.writeText(url);
    setSuccess('Link copiado para a área de transferência!');
    setTimeout(() => setSuccess(null), 3000);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  };

  return (
    <main className="upload-page">
      <div className="upload-shell">
        <header className="upload-header">
          <Link href="/" className="brand" aria-label="VIP, página inicial">
            <span className="brand-mark">V</span>
            <span className="brand-name">VIP<span>.</span></span>
          </Link>
          <Link
            href="/"
            className="back-link"
          >
            <ArrowLeft className="w-4 h-4" />
            Página inicial
          </Link>
        </header>

        <section className="upload-intro">
          <div>
            <div className="eyebrow"><span /> SUA BIBLIOTECA VIP</div>
            <h1>Suas imagens,<br /><em>em um só lugar.</em></h1>
            <p>Envie uma imagem para criar um link de compartilhamento.</p>
          </div>
          <div className="library-summary">
            <span className="summary-icon"><ImageIcon size={19} aria-hidden="true" /></span>
            <span><strong>{images.length.toString().padStart(2, '0')}</strong><small>{images.length === 1 ? 'imagem enviada' : 'imagens enviadas'}</small></span>
          </div>
        </section>

        {error && (
          <div className="notice notice-error" role="alert">
            <AlertCircle size={19} aria-hidden="true" />
            <div>
              <h3>{error.message}</h3>
              {error.detail && (
                <p>{error.detail}</p>
              )}
            </div>
          </div>
        )}

        {success && (
          <div className="notice notice-success" role="status" aria-live="polite">
            <CheckCircle size={19} aria-hidden="true" />
            <p>{success}</p>
          </div>
        )}

        <section className="upload-panel">
          <div className="upload-panel-heading">
            <span className="upload-icon"><UploadCloud size={22} aria-hidden="true" /></span>
            <div><h2>Adicionar imagem</h2><p>Envie um novo arquivo para sua biblioteca.</p></div>
          </div>
          <div className="upload-dropzone">
            <span className="dropzone-icon"><ImageIcon size={24} aria-hidden="true" /></span>
            <strong>Escolha uma imagem do seu dispositivo</strong>
            <p>JPEG, PNG, WebP ou GIF · até 5 MB</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileSelect}
            disabled={uploading}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="button-primary upload-button"
          >
            {uploading ? <><LoaderCircle size={17} className="spin-icon" aria-hidden="true" /> Enviando imagem...</> : <><UploadCloud size={17} aria-hidden="true" /> Selecionar imagem</>}
          </button>
            <span className="upload-footnote"><Sparkles size={14} aria-hidden="true" /> O link fica pronto após o envio.</span>
          </div>
        </section>

        <section className="gallery-section">
          <div className="gallery-heading">
            <div><div className="eyebrow"><span /> BIBLIOTECA</div><h2>Imagens enviadas</h2></div>
            <span className="gallery-count">{images.length} {images.length === 1 ? 'arquivo' : 'arquivos'}</span>
          </div>

          {loading ? (
            <div className="loading-grid" role="status" aria-label="Carregando imagens">
              <div className="loading-card" /><div className="loading-card" />
            </div>
          ) : images.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon"><ImageIcon size={23} aria-hidden="true" /></span>
              <h3>Sua biblioteca começa aqui</h3>
              <p>Quando você enviar uma imagem, ela aparecerá nesta área.</p>
              <button className="text-link empty-action" onClick={() => fileInputRef.current?.click()}>
                Enviar primeira imagem <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="image-grid">
              {images.map((image) => (
                <article key={image.shortId} className="image-card">
                  <div className="upload-image-frame">
                    <img src={image.imageUrl || image.shortUrl} alt={image.fileName} />
                    <span className="image-badge"><Sparkles size={12} aria-hidden="true" /> VIP</span>
                  </div>
                  <div className="image-card-body">
                    <div className="image-card-title">
                      <p title={image.fileName}>{image.fileName}</p>
                      <span>{formatFileSize(image.fileSize)}</span>
                    </div>
                    <div className="image-link-row">
                      <button
                        onClick={() => copyToClipboard(image.shortUrl)}
                        className="copy-button"
                      >
                        <Copy className="w-4 h-4" />
                        Copiar link
                      </button>
                      <a href={image.shortUrl} target="_blank" rel="noreferrer" className="open-link" aria-label={`Abrir imagem ${image.fileName}`}>
                        <ArrowUpRight size={17} aria-hidden="true" />
                      </a>
                    </div>
                    <div className="image-date">{new Date(image.createdAt).toLocaleDateString('pt-BR')}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="upload-footer"><span>VIP<span className="footer-dot">.</span></span><p>Compartilhamento visual com mais cuidado.</p></footer>
      </div>
    </main>
  );
}
