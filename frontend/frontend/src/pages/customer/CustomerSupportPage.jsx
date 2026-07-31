import { useEffect, useState } from "react";
import { getCustomerLead } from "../../api/customerApi";

export default function CustomerSupportPage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerLead();
        setLead(data);
      } catch (err) {
        console.error("Failed to load customer support info:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-headphones me-2 text-primary"></i>Support Center</h2>
        <p className="text-muted mb-0">Open ticket, view FAQs, or contact our support team.</p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <div className="row g-4">
          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm p-4 bg-white h-100" style={{ borderRadius: 12 }}>
              <h5 className="fw-bold mb-3">Submit a Ticket</h5>
              <form onSubmit={(e) => { e.preventDefault(); alert("Ticket submitted successfully!"); }}>
                <div className="mb-3">
                  <label className="form-label">Subject</label>
                  <input type="text" className="form-control" placeholder="e.g. Artwork upload issue" required />
                </div>
                <div className="mb-3">
                  <label className="form-label">Category</label>
                  <select className="form-select">
                    <option>Billing & Payment</option>
                    <option>Production Quality</option>
                    <option>Delivery Delay</option>
                    <option>Design Issue</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label">Message</label>
                  <textarea className="form-control" rows="4" placeholder="Detail your concern..." required></textarea>
                </div>
                <button type="submit" className="btn btn-primary">Submit Ticket</button>
              </form>
            </div>
          </div>

          <div className="col-12 col-md-6">
            <div className="card border-0 shadow-sm p-4 bg-white h-100" style={{ borderRadius: 12 }}>
              <h5 className="fw-bold mb-3">Frequently Asked Questions</h5>
              <div className="accordion" id="faqAccordion">
                <div className="accordion-item border-0 border-bottom">
                  <h2 className="accordion-header">
                    <button className="accordion-button collapsed bg-white fw-semibold" type="button" data-bs-toggle="collapse" data-bs-target="#faq1">
                      How long does design approval take?
                    </button>
                  </h2>
                  <div id="faq1" className="accordion-collapse collapse" data-bs-parent="#faqAccordion">
                    <div className="accordion-body text-muted small">
                      Usually, artwork proofs are created and uploaded within 24-48 business hours after lead conversion.
                    </div>
                  </div>
                </div>

                <div className="accordion-item border-0 border-bottom">
                  <h2 className="accordion-header">
                    <button className="accordion-button collapsed bg-white fw-semibold" type="button" data-bs-toggle="collapse" data-bs-target="#faq2">
                      When will my production start?
                    </button>
                  </h2>
                  <div id="faq2" className="accordion-collapse collapse" data-bs-parent="#faqAccordion">
                    <div className="accordion-body text-muted small">
                      Production starts immediately after you click approve on the Design/Artwork page and the advance payment is verified.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
