interface FieldErrorProps {
  id: string;
  message?: string;
}

const FieldError = ({ id, message }: FieldErrorProps) =>
  message ? (
    <p id={id} className="text-body-sm mt-1 text-destructive">
      {message}
    </p>
  ) : null;

export default FieldError;
