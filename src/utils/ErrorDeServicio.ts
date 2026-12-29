// Error de negocio lanzado por los servicios. Lleva el status HTTP que el
// controlador debe responder; los servicios no conocen req ni res.
export class ErrorDeServicio extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ErrorDeServicio';
  }
}
